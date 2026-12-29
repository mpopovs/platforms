/**
 * Copy viewers from the old Supabase site into this installation. The old site
 * is only read, never changed. Ids, short codes, PINs and drawing numbers stay
 * the same, so printed worksheets and QR codes keep working once the web
 * address points here.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... pnpm import-supabase
 *       lists the viewers on the old site
 *   ... pnpm import-supabase --viewer hHk3 [--viewer ...]
 *       copies them with their classes, models, drawings, survey answers and exhibitions
 *
 *   --without-names    leave out children's names and ages
 *   --allow-missing    go on when a file no longer exists on the old site
 *
 * Staff logins are not copied; use `pnpm create-staff`.
 */
import path from 'node:path';
import { getDb } from '../lib/db';
import { BUCKETS, type Bucket, saveFile, trashFiles } from '../lib/storage';

type Row = Record<string, any>;

const args = process.argv.slice(2);
const wanted = args.filter((_, i) => args[i - 1] === '--viewer');
const withoutNames = args.includes('--without-names');
const allowMissing = args.includes('--allow-missing');

const SOURCE = (process.env.SUPABASE_URL ?? '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const PAGE = 1000;

/** Read from the old site, trying again when it is busy. */
async function request(address: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(SOURCE + address, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
      if ((response.status < 500 && response.status !== 429) || attempt === 4) return response;
    } catch (error) {
      if (attempt === 4) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
  }
}

async function readTable(table: string, filter = ''): Promise<Row[]> {
  const rows: Row[] = [];
  for (;;) {
    const response = await request(`/rest/v1/${table}?select=*&order=id&limit=${PAGE}&offset=${rows.length}${filter}`);
    if (!response.ok) throw new Error(`Reading ${table} failed: HTTP ${response.status} ${await response.text()}`);
    const page = (await response.json()) as Row[];
    // The old site may return fewer rows than asked for, so only an empty page is the end.
    if (page.length === 0) return rows;
    rows.push(...page);
  }
}

async function readWhereIn(table: string, column: string, values: string[]): Promise<Row[]> {
  const rows: Row[] = [];
  for (let i = 0; i < values.length; i += 50) {
    const list = values.slice(i, i + 50).map((value) => `"${value}"`).join(',');
    rows.push(...(await readTable(table, `&${column}=in.(${encodeURIComponent(list)})`)));
  }
  return rows;
}

// ─── Files ──────────────────────────────────────────────────────────────────

const BUCKET_FOR: Record<string, Bucket> = {
  '3d-models': BUCKETS.MODELS_3D,
  'texture-templates': BUCKETS.TEXTURE_TEMPLATES,
  'processed-textures': BUCKETS.PROCESSED_TEXTURES,
  'viewer-logos': BUCKETS.VIEWER_LOGOS,
  'user-texture-photos': BUCKETS.ORIGINAL_PHOTOS,
};
const STORED_FILE = /^https?:\/\/[^/]+\/storage\/v1\/(?:object|render\/image)\/public\/([^/]+)\/([^?#]+)/;
const STORED_FILES_IN_TEXT = /https?:\/\/[^/\s"'()<>]+\/storage\/v1\/(?:object|render\/image)\/public\/[^\s"'()<>\\]+/g;

const copies = new Map<string, Promise<string | null>>();
const savedUrls: string[] = [];
const missing: string[] = [];

/** Copy one stored file (once). Returns its new address, or null if it no longer exists. */
function copyFile(url: string, folder: string, bucket?: Bucket): Promise<string | null> {
  const match = STORED_FILE.exec(url);
  const target = match && (bucket ?? BUCKET_FOR[match[1]]);
  if (!target) return Promise.resolve(url);

  const [, sourceBucket, sourcePath] = match;
  const key = `${target} ${sourceBucket}/${sourcePath}`;
  let copy = copies.get(key);
  if (!copy) {
    copy = (async () => {
      const response = await request(`/storage/v1/object/${sourceBucket}/${sourcePath}`);
      // Supabase may answer 400 "Object not found" for files that don't exist.
      if (response.status === 404 || response.status === 400) {
        missing.push(url);
        return null;
      }
      if (!response.ok) throw new Error(`Downloading ${url} failed: HTTP ${response.status}`);
      const extension = path.extname(sourcePath).slice(1).toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
      const saved = await saveFile(target, [folder], extension, Buffer.from(await response.arrayBuffer()));
      savedUrls.push(saved);
      return saved;
    })();
    copies.set(key, copy);
  }
  return copy;
}

const copyIfAny = (url: string | null, folder: string) => (url ? copyFile(url, folder) : Promise.resolve(null));

/** Copy every stored file mentioned anywhere in a settings object, such as pictures on worksheets. */
async function copyFilesInside<T>(value: T, folder: string): Promise<T> {
  let json = JSON.stringify(value);
  for (const url of new Set(json.match(STORED_FILES_IN_TEXT))) {
    json = json.replaceAll(url, (await copyFile(url, folder)) ?? '');
  }
  return JSON.parse(json);
}

async function inParallel<T>(items: T[], label: string, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < items.length) {
      try {
        await work(items[next++]);
      } catch (error) {
        next = items.length; // The other workers finish what they are doing, then stop.
        throw error;
      }
      if (++done % 100 === 0 || done === items.length) console.log(`  ${label}: ${done} of ${items.length}`);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}

// ─── The import ─────────────────────────────────────────────────────────────

/** Settings of features this version doesn't have. */
const REMOVED_SETTINGS = [
  'widgetEnabled',
  'storageMode',
  'enableArucoDetection',
  'surveyEnabled',
  'surveyLanguage',
  'research_purpose',
  'research_purpose_translations',
];
const iso = (value: string | null) => (value ? new Date(value) : new Date()).toISOString();

async function main() {
  if (!SOURCE || !KEY) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.');

  const allViewers = await readTable('viewers');
  const museumViewers = allViewers.filter((viewer) => !viewer.parent_viewer_id);
  if (wanted.length === 0) {
    console.log('Viewers on the old site (short code, name, classes):');
    for (const viewer of museumViewers) {
      const classes = allViewers.filter((v) => v.parent_viewer_id === viewer.id).length;
      console.log(`  ${viewer.short_code ?? viewer.id}  ${viewer.name}  (${classes} classes)`);
    }
    console.log('\nCopy one with: pnpm import-supabase --viewer <short code>');
    return;
  }

  const chosen = wanted.map((name) => {
    const viewer = museumViewers.find((v) => v.short_code === name || v.id === name);
    if (!viewer) throw new Error(`There is no museum viewer "${name}" on the old site.`);
    return viewer;
  });
  const chosenIds = new Set<string>(chosen.map((viewer) => viewer.id));
  // Museum viewers first, because classes refer to them.
  const viewers = [...chosen, ...allViewers.filter((viewer) => chosenIds.has(viewer.parent_viewer_id))];
  const viewerIds = viewers.map((viewer) => viewer.id as string);
  const known = new Set(viewerIds);

  const db = getDb();
  const existing = viewers.find((viewer) => db.prepare('SELECT 1 FROM viewers WHERE id = ?').get(viewer.id));
  if (existing) throw new Error(`"${existing.name}" is already here. Delete it first to import it again.`);

  console.log('Reading the old database…');
  const models = await readWhereIn('viewer_models', 'viewer_id', [...chosenIds]);
  const allTextures = await readWhereIn('model_textures', 'model_id', models.map((model) => model.id));
  const queue = await readWhereIn('texture_queue', 'viewer_id', viewerIds);
  const registrations = await readWhereIn('classroom_registrations', 'viewer_id', viewerIds);
  const answers = await readWhereIn('teacher_survey_responses', 'viewer_id', viewerIds);
  const allExhibitions = await readTable('exhibition_configs');
  const exhibitions = allExhibitions.filter((row) => {
    const shown = (row.config?.cells ?? []).map((cell: Row) => cell.viewerId).filter(Boolean);
    return shown.length > 0 && shown.every((id: string) => known.has(id));
  });
  const [newest] = await (
    await request('/rest/v1/texture_queue?select=queue_number&order=queue_number.desc&limit=1')
  ).json();
  const highestNumber = Number(newest?.queue_number ?? 0);
  const numberOf = new Map(queue.map((row) => [row.texture_id, row.queue_number]));

  console.log('Copying files…');
  for (const viewer of viewers) {
    viewer.logo_url = await copyIfAny(viewer.logo_url, viewer.id);
    viewer.settings = await copyFilesInside(viewer.settings ?? {}, viewer.id);
    for (const key of REMOVED_SETTINGS) delete viewer.settings[key];
  }
  await inParallel(models, 'models', async (model) => {
    model.model_file_url = await copyIfAny(model.model_file_url, model.viewer_id);
    if (!model.model_file_url) throw new Error(`The 3D file of "${model.name}" no longer exists on the old site.`);
    model.texture_template_url = await copyIfAny(model.texture_template_url, model.viewer_id);
    model.uv_map_url = await copyIfAny(model.uv_map_url, model.viewer_id);
  });
  await inParallel(allTextures, 'drawings', async (texture) => {
    // Drawings from the old website widget had no processed picture of their own, only the photo.
    texture.corrected_texture_url = texture.corrected_texture_url?.startsWith('local://')
      ? await copyFile(texture.original_photo_url, texture.model_id, BUCKETS.PROCESSED_TEXTURES)
      : await copyIfAny(texture.corrected_texture_url, texture.model_id);
    texture.original_photo_url = await copyIfAny(texture.original_photo_url, texture.model_id);
  });

  if (missing.length > 0) {
    console.log(`\n${missing.length} files no longer exist on the old site:`);
    for (const url of missing.slice(0, 20)) console.log(`  ${url}`);
    if (missing.length > 20) console.log(`  … and ${missing.length - 20} more`);
    if (!allowMissing) throw new Error('Nothing was imported. Add --allow-missing to import without them.');
  }
  const textures = allTextures.filter((texture) => texture.corrected_texture_url);

  console.log('Saving…');
  const insert = (table: string, columns: string[], rows: Row[]) => {
    const statement = db.prepare(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map((column) => `@${column}`).join(', ')})`
    );
    for (const row of rows) statement.run(Object.fromEntries(columns.map((column) => [column, row[column] ?? null])));
  };
  db.transaction(() => {
    insert(
      'viewers',
      ['id', 'name', 'pin_hash', 'short_code', 'logo_url', 'parent_viewer_id', 'settings', 'created_at', 'updated_at'],
      viewers.map((v) => ({
        ...v,
        settings: JSON.stringify(v.settings),
        created_at: iso(v.created_at),
        updated_at: iso(v.updated_at),
      }))
    );
    insert(
      'viewer_models',
      [
        'id', 'viewer_id', 'name', 'model_file_url', 'texture_template_url', 'order_index',
        'short_code', 'uv_map_url', 'marker_id_base', 'created_at', 'updated_at',
      ],
      models.map((m) => ({ ...m, created_at: iso(m.created_at), updated_at: iso(m.updated_at) }))
    );
    insert(
      'model_textures',
      [
        'id', 'model_id', 'original_photo_url', 'corrected_texture_url', 'upload_source_viewer_id',
        'author_name', 'author_age', 'queue_number', 'uploaded_at', 'processed_at',
      ],
      textures.map((t) => ({
        ...t,
        upload_source_viewer_id: known.has(t.upload_source_viewer_id) ? t.upload_source_viewer_id : null,
        author_name: withoutNames ? null : t.author_name,
        author_age: withoutNames ? null : t.author_age,
        queue_number: numberOf.get(t.id),
        uploaded_at: iso(t.uploaded_at),
        processed_at: iso(t.processed_at),
      }))
    );
    insert(
      'classroom_registrations',
      ['viewer_id', 'parent_viewer_id', 'school_name', 'teacher_name', 'teacher_email', 'child_count', 'created_at'],
      registrations.map((r) => ({
        ...r,
        parent_viewer_id: known.has(r.parent_viewer_id) ? r.parent_viewer_id : null,
        created_at: iso(r.created_at),
      }))
    );
    insert(
      'teacher_survey_responses',
      ['viewer_id', 'pin', 'lang', 'answers', 'created_at'],
      answers.map((a) => ({ ...a, answers: JSON.stringify(a.answers), created_at: iso(a.created_at) }))
    );
    insert(
      'exhibition_configs',
      ['id', 'name', 'config', 'access_token', 'created_at', 'updated_at'],
      exhibitions.map((e) => ({
        ...e,
        config: JSON.stringify(e.config),
        created_at: iso(e.created_at),
        updated_at: iso(e.updated_at),
      }))
    );
    // New drawings go on counting after the highest number ever given out.
    db.prepare(
      `INSERT INTO counters (name, value) VALUES ('queue_number', ?)
       ON CONFLICT(name) DO UPDATE SET value = MAX(value, excluded.value)`
    ).run(highestNumber);
  })();

  // Counted again from the new database, not from what was sent to it.
  const marks = viewerIds.map(() => '?').join(', ');
  const count = (table: string, column = 'viewer_id') =>
    (db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} IN (${marks})`).get(viewerIds) as { n: number }).n;
  const result = [
    { what: 'viewers and classes', old: viewers.length, new: count('viewers', 'id') },
    { what: 'models', old: models.length, new: count('viewer_models') },
    {
      what: 'drawings',
      old: allTextures.length,
      new: count('model_textures t JOIN viewer_models m ON m.id = t.model_id', 'm.viewer_id'),
    },
    { what: 'class registrations', old: registrations.length, new: count('classroom_registrations') },
    { what: 'teacher survey answers', old: answers.length, new: count('teacher_survey_responses') },
  ];
  console.table(result);
  console.log(`${exhibitions.length} exhibitions and ${savedUrls.length} files copied.`);
  console.log(`The next drawing gets number ${highestNumber + 1}.`);
  const others = allExhibitions.filter((row) => !exhibitions.includes(row));
  if (others.length > 0) {
    console.log(`Exhibitions not copied, because they are empty or show other viewers: ${others.map((e) => e.name).join(', ')}`);
  }
  if (result.some((row) => row.old !== row.new)) {
    console.log('The counts differ: drawings whose picture no longer exists were left out.');
    process.exitCode = 2;
  }
}

main().catch(async (error) => {
  console.error(`\nImport failed: ${error.message}`);
  // The database is written in one go at the end, so only files copied so far have to be cleared away.
  await Promise.allSettled(copies.values());
  await trashFiles(savedUrls);
  process.exit(1);
});
