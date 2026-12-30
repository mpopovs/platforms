import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import sharp from 'sharp';

/** Runs the import, backup and restore scripts the way staff do, against a stand-in for the old Supabase site. */

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'claypixels-scripts-'));
const dataDir = path.join(root, 'data');
const backupDir = path.join(root, 'backup');
const dbFile = path.join(dataDir, 'claypixels.db');
let server: http.Server;
let address = '';
let picture: Buffer;

let currentData = dataDir;
function run(script: string, ...args: string[]): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--import', 'tsx', `scripts/${script}.ts`, ...args], {
      env: {
        ...process.env,
        DATA_DIR: currentData,
        BACKUP_DIR: backupDir,
        SUPABASE_URL: address,
        SUPABASE_SERVICE_ROLE_KEY: 'key',
      },
    });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => resolve({ code, output }));
  });
}

function query<T = any>(sql: string): T[] {
  const db = new Database(dbFile, { readonly: true });
  try {
    return db.prepare(sql).all() as T[];
  } finally {
    db.close();
  }
}

const storedFiles = () =>
  (fs.readdirSync(path.join(dataDir, 'files'), { recursive: true, withFileTypes: true }) as fs.Dirent[]).filter((e) => e.isFile());

const at = '2026-05-01T10:00:00+00:00';
const stored = (bucket: string, name: string) => `https://old.supabase.co/storage/v1/object/public/${bucket}/${name}`;
const texture = (id: string, source: string | null, file = `${id}.webp`) => ({
  id,
  model_id: 'm1',
  original_photo_url: stored('user-texture-photos', `${id}.jpg`),
  corrected_texture_url: file.startsWith('local://') ? file : stored('processed-textures', file),
  upload_source_viewer_id: source,
  author_name: 'Anna',
  author_age: 9,
  uploaded_at: at,
  processed_at: at,
});

const tables: Record<string, any[]> = {
  viewers: [
    {
      id: 'v1', name: 'Museum', pin_hash: '$2b$hash', short_code: 'hHk3', logo_url: stored('viewer-logos', 'logo.svg'),
      parent_viewer_id: null, created_at: at, updated_at: at,
      settings: { classroomEnabled: true, widgetEnabled: true, worksheetLayout: { elements: [{ src: stored('viewer-logos', 'pic.png') }] } },
    },
    { id: 'c1', name: 'Class', pin_hash: 'p', short_code: 'cls1', logo_url: null, parent_viewer_id: 'v1', settings: null, created_at: at, updated_at: at },
    { id: 'v2', name: 'Another museum', pin_hash: 'p', short_code: 'othr', logo_url: null, parent_viewer_id: null, settings: {}, created_at: at, updated_at: at },
  ],
  viewer_models: [
    {
      id: 'm1', viewer_id: 'v1', name: 'Cup', model_file_url: stored('3d-models', 'cup.glb'), texture_template_url: null,
      uv_map_url: stored('texture-templates', 'cup.svg'), order_index: 0, short_code: 'mdl1', marker_id_base: 4, created_at: at, updated_at: at,
    },
    { id: 'm2', viewer_id: 'v2', name: 'Theirs', model_file_url: stored('3d-models', 'x.glb'), order_index: 0, created_at: at, updated_at: at },
  ],
  model_textures: [texture('t1', 'v1'), texture('t2', 'c1'), texture('t3', null, 'local://widget'), texture('t4', 'v1', 'gone.webp')],
  texture_queue: [
    { id: 'q1', texture_id: 't1', viewer_id: 'v1', queue_number: 41 },
    { id: 'q2', texture_id: 't2', viewer_id: 'c1', queue_number: 42 },
    { id: 'q3', texture_id: 'zz', viewer_id: 'v2', queue_number: 90 },
  ],
  classroom_registrations: [
    { id: 'r1', viewer_id: 'c1', parent_viewer_id: 'v1', school_name: 'School', teacher_name: 'T', teacher_email: 't@x.y', child_count: 20, created_at: at },
  ],
  teacher_survey_responses: [
    { id: 's1', viewer_id: 'c1', pin: null, lang: 'lv', answers: [{ question_id: 'q', value: 'Labi' }], created_at: at },
  ],
  exhibition_configs: [
    { id: 'e1', name: 'Wall', access_token: 'tok1', config: { cells: [{ viewerId: 'v1', modelId: 'm1' }] }, created_at: at, updated_at: at },
    { id: 'e2', name: 'Theirs', access_token: 'tok2', config: { cells: [{ viewerId: 'v2', modelId: 'm2' }] }, created_at: at, updated_at: at },
  ],
};

before(async () => {
  picture = await sharp({ create: { width: 2048, height: 2048, channels: 3, background: '#c33' } }).png().toBuffer();
  server = http.createServer((req, res) => {
    const url = new URL(req.url!, 'http://x');
    if (req.method !== 'GET' || req.headers.apikey !== 'key') return void res.writeHead(403).end();
    if (url.pathname.startsWith('/storage/v1/object/')) {
      if (url.pathname.includes('gone')) return void res.writeHead(400).end('{"error":"not_found"}');
      if (url.pathname.includes('processed-textures')) return void res.end(picture);
      return void res.end(`file ${url.pathname}`);
    }
    let rows = tables[url.pathname.replace('/rest/v1/', '')] ?? [];
    for (const [column, value] of url.searchParams) {
      if (value.startsWith('in.(')) {
        const list = value.slice(4, -1).split(',').map((v) => v.replaceAll('"', ''));
        rows = rows.filter((row) => list.includes(row[column]));
      }
    }
    if (url.searchParams.get('order') === 'queue_number.desc') rows = [...rows].sort((a, b) => b.queue_number - a.queue_number);
    const offset = Number(url.searchParams.get('offset') ?? 0);
    // Fewer rows per answer than asked for, as Supabase may do.
    const size = Math.min(2, Number(url.searchParams.get('limit')));
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(rows.slice(offset, offset + size)));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  address = `http://127.0.0.1:${(server.address() as any).port}`;
});

after(() => {
  server.close();
  fs.rmSync(root, { recursive: true, force: true });
});

describe('import from the old site, then backup and restore', () => {
  test('lists the museum viewers', async () => {
    const { code, output } = await run('import-supabase');
    assert.equal(code, 0, output);
    assert.match(output, /hHk3\s+Museum\s+\(1 classes\)/);
    assert.doesNotMatch(output, /cls1/);
  });

  test('imports nothing when a file is missing, unless told to go on', async () => {
    const { code, output } = await run('import-supabase', '--viewer', 'hHk3');
    assert.equal(code, 1, output);
    assert.match(output, /Nothing was imported/);
    assert.equal(query('SELECT * FROM viewers').length, 0);
    assert.equal(storedFiles().length, 0, 'files copied so far were cleared away');
  });

  test('copies one museum with its class, keeping ids, codes and numbers', async () => {
    const { code, output } = await run('import-supabase', '--viewer', 'hHk3', '--allow-missing', '--without-names');
    assert.equal(code, 2, output); // One drawing no longer exists, and the script says so.
    assert.deepEqual(
      query('SELECT id, short_code, pin_hash, parent_viewer_id FROM viewers ORDER BY id'),
      [
        { id: 'c1', short_code: 'cls1', pin_hash: 'p', parent_viewer_id: 'v1' },
        { id: 'v1', short_code: 'hHk3', pin_hash: '$2b$hash', parent_viewer_id: null },
      ]
    );
    assert.deepEqual(query('SELECT id, short_code, marker_id_base FROM viewer_models'), [{ id: 'm1', short_code: 'mdl1', marker_id_base: 4 }]);
    assert.deepEqual(query('SELECT id, queue_number, author_name, author_age, upload_source_viewer_id AS source FROM model_textures ORDER BY id'), [
      { id: 't1', queue_number: 41, author_name: null, author_age: null, source: 'v1' },
      { id: 't2', queue_number: 42, author_name: null, author_age: null, source: 'c1' },
      { id: 't3', queue_number: null, author_name: null, author_age: null, source: null },
    ]);
    assert.deepEqual(query('SELECT value FROM counters'), [{ value: 90 }]);
    assert.deepEqual(query('SELECT name, access_token FROM exhibition_configs'), [{ name: 'Wall', access_token: 'tok1' }]);
    assert.equal(query('SELECT * FROM classroom_registrations').length, 1);
    assert.equal(JSON.parse(query('SELECT answers FROM teacher_survey_responses')[0].answers)[0].value, 'Labi');

    const [{ settings }] = query("SELECT settings FROM viewers WHERE id = 'v1'");
    assert.match(JSON.parse(settings).worksheetLayout.elements[0].src, /^\/files\/viewer-logos\/v1\/.+\.png$/);
    assert.equal(JSON.parse(settings).widgetEnabled, undefined);
    assert.doesNotMatch(JSON.stringify(query('SELECT * FROM viewers').concat(query('SELECT * FROM viewer_models'), query('SELECT * FROM model_textures'))), /supabase/);
  });

  test('refuses to import the same viewer twice', async () => {
    const before = storedFiles().length;
    const { code, output } = await run('import-supabase', '--viewer', 'hHk3', '--allow-missing');
    assert.equal(code, 1);
    assert.match(output, /already here/);
    assert.equal(storedFiles().length, before);
  });

  test('a backup brings back the database and the files after everything is lost', async () => {
    const backup = await run('backup');
    assert.equal(backup.code, 0, backup.output);
    const files = storedFiles().length;
    const viewers = query('SELECT * FROM viewers ORDER BY id');

    fs.rmSync(dataDir, { recursive: true });
    const restore = await run('restore', 'latest');
    assert.equal(restore.code, 0, restore.output);
    assert.deepEqual(query('SELECT * FROM viewers ORDER BY id'), viewers);
    assert.equal(storedFiles().length, files);
  });

  test('restoring keeps the database that was there', async () => {
    const { code, output } = await run('restore', 'latest');
    assert.equal(code, 0, output);
    assert.ok(fs.readdirSync(dataDir).some((name) => name.includes('.before-restore-')));
    assert.equal((await run('restore', 'nope.db')).code, 1);
  });

  test('files deleted over 30 days ago leave the backup too', async () => {
    const [{ corrected_texture_url: url }] = query("SELECT corrected_texture_url FROM model_textures WHERE id = 't1'");
    const relative = url.replace('/files/', '');
    const trashed = path.join(dataDir, 'trash', `processed-textures_${path.basename(relative)}`);
    fs.mkdirSync(path.dirname(trashed), { recursive: true });
    fs.renameSync(path.join(dataDir, 'files', relative), trashed);
    await run('backup');
    assert.ok(fs.existsSync(path.join(backupDir, 'files', relative)), 'still kept while recently deleted');

    const longAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    fs.utimesSync(trashed, longAgo, longAgo);
    await run('backup');
    assert.ok(!fs.existsSync(path.join(backupDir, 'files', relative)));
    assert.ok(!fs.existsSync(trashed));
  });

  test('create-staff adds a login', async () => {
    const { code, output } = await run('create-staff', 'staff@museum.test');
    assert.equal(code, 0, output);
    assert.match(output, /password: \S{16}/);
    assert.equal(query('SELECT email FROM staff')[0].email, 'staff@museum.test');
  });
});

describe('import of one viewer with its drawings put aside', () => {
  const folder = path.join(root, 'archive-data');
  before(() => (currentData = folder));
  after(() => (currentData = dataDir));

  test('copies the viewer and models, and keeps small pictures of the drawings outside the display', async () => {
    const { code, output } = await run(
      'import-supabase', '--viewer', 'museum', '--without-classes', '--archive-drawings', '--allow-missing'
    );
    assert.equal(code, 1, 'two viewers have "museum" in their name');
    assert.match(output, /Several viewers match/);

    const result = await run('import-supabase', '--viewer', 'hHk3', '--without-classes', '--archive-drawings', '--allow-missing');
    assert.equal(result.code, 2, result.output); // One drawing is missing on the old site.
    const db = new Database(path.join(folder, 'claypixels.db'), { readonly: true });
    const count = (table: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
    assert.deepEqual(db.prepare('SELECT id FROM viewers').all(), [{ id: 'v1' }]);
    assert.equal(count('viewer_models'), 1);
    assert.equal(count('model_textures'), 0);
    assert.equal(count('classroom_registrations') + count('teacher_survey_responses'), 0);
    assert.deepEqual(db.prepare('SELECT value FROM counters').all(), [{ value: 90 }]);
    db.close();

    const archive = path.join(folder, 'files', 'old-drawings', 'v1');
    const drawing = path.join(archive, 'Cup_m1', '42_2026-05-01_t2.webp'); // Drawn in a class, kept with the museum's model.
    const { width, format } = await sharp(drawing).metadata();
    assert.deepEqual([width, format], [1024, 'webp']);
    const list = fs.readFileSync(path.join(archive, 'drawings.csv'), 'utf8');
    assert.match(list, /"Cup_m1\/41_2026-05-01_t1\.webp","41","2026-05-01T10:00:00\.000Z","m1","Cup","t1"/);
    assert.doesNotMatch(list, /Anna/);
    assert.ok(!fs.existsSync(path.join(folder, 'old-drawings-part')));
    assert.ok(!fs.existsSync(path.join(folder, 'files', 'original-photos')), 'photos stay on the old site');
  });
});

test('file addresses follow the app when it moves to another path', async () => {
  const folder = path.join(root, 'moved');
  const read = (basePath: string, sql: string) =>
    new Promise<string>((resolve, reject) => {
      const child = spawn(
        process.execPath,
        ['--import', 'tsx', '-e', `const q = require('./lib/db').getDb().prepare(process.argv[1]); console.log(JSON.stringify(q.reader ? q.all() : q.run()));`, sql],
        { env: { ...process.env, DATA_DIR: folder, NEXT_PUBLIC_BASE_PATH: basePath } }
      );
      let output = '';
      child.stdout.on('data', (chunk) => (output += chunk));
      child.stderr.on('data', (chunk) => (output += chunk));
      child.on('close', (code) => (code === 0 ? resolve(output) : reject(new Error(output))));
    });
  await read('', `INSERT INTO viewers (id, name, pin_hash, logo_url, settings, created_at, updated_at) VALUES
    ('v', 'v', 'x', '/files/viewer-logos/a.png', '{"src":"/files/viewer-logos/b.png","other":"https://x.y/files/viewer-logos/c.png"}', '', '')`);
  const select = 'SELECT logo_url, settings FROM viewers';
  const moved = {
    logo_url: '/claypixels/files/viewer-logos/a.png',
    settings: '{"src":"/claypixels/files/viewer-logos/b.png","other":"https://x.y/files/viewer-logos/c.png"}',
  };
  assert.deepEqual(JSON.parse(await read('/claypixels', select)), [moved]);
  assert.deepEqual(JSON.parse(await read('/claypixels', select)), [moved]);
  assert.equal(JSON.parse(await read('', select))[0].logo_url, '/files/viewer-logos/a.png');
});
