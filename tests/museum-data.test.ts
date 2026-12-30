import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// A throwaway data folder, set before anything opens the database.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'claypixels-test-'));
process.env.DATA_DIR = dataDir;
process.env.PUBLIC_URL = 'https://museum.test/';

const viewers = require('../lib/viewers');
const storage = require('../lib/storage');
const attempts = require('../lib/login-attempts');
const { getDb } = require('../lib/db');
const { generateTextureTemplate } = require('../lib/qr-codes');

after(() => {
  getDb().close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

const addViewer = (id: string, parentViewerId: string | null = null) =>
  viewers.createViewer({ id, name: id, pinHash: 'x', shortCode: `c${id}`, parentViewerId, settings: { classroomEnabled: true } });

const addModel = async (id: string, viewerId: string) =>
  viewers.createViewerModel({
    id,
    viewerId,
    name: id,
    fileUrl: await storage.saveFile(storage.BUCKETS.MODELS_3D, [viewerId, id], 'glb', Buffer.from('model')),
    shortCode: `s${id}`,
    markerIdBase: await viewers.getFreeMarkerIdBase(viewerId),
  });

const addDrawing = async (id: string, modelId: string, sourceViewerId: string) =>
  viewers.createModelTexture({
    id,
    modelId,
    originalPhotoUrl: await storage.saveFile(storage.BUCKETS.ORIGINAL_PHOTOS, [sourceViewerId], 'jpg', Buffer.from('o')),
    correctedTextureUrl: await storage.saveFile(storage.BUCKETS.PROCESSED_TEXTURES, [sourceViewerId], 'webp', Buffer.from('t')),
    sourceViewerId,
  });

const latest = (models: any[], id: string) => models.find((m) => m.id === id).latest_texture?.id;

describe('museum data', () => {
  before(async () => {
    await addViewer('museum');
    await addViewer('classA', 'museum');
    await addViewer('classB', 'museum');
    await addModel('cup', 'museum');
    await addModel('vase', 'museum');
  });

  test('upload addresses follow PUBLIC_URL, and models get separate markers', async () => {
    const [cup, vase] = await viewers.getViewerModels('museum');
    assert.equal(cup.qr_code_data, 'https://museum.test/u/scup');
    assert.deepEqual([cup.marker_id_base, vase.marker_id_base], [0, 4]);
    assert.deepEqual([cup.order_index, vase.order_index], [0, 1]);
  });

  test('a class sees its own newest drawing, otherwise the newest by anyone', async () => {
    assert.deepEqual(await addDrawing('t1', 'cup', 'classA'), { queueNumber: 1 });
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.deepEqual(await addDrawing('t2', 'cup', 'museum'), { queueNumber: 2 });

    const load = async (id: string) => viewers.getViewerModelsWithTextures(await viewers.getViewerConfig(id));
    assert.equal(latest(await load('museum'), 'cup'), 't2');
    assert.equal(latest(await load('classA'), 'cup'), 't1');
    assert.equal(latest(await load('classB'), 'cup'), 't2');
    assert.equal(latest(await load('museum'), 'vase'), undefined);
  });

  test('all drawings of a class are only its own, and never reveal original photos', async () => {
    const models = await viewers.getViewerModelsWithAllTextures(await viewers.getViewerConfig('classA'));
    const cup = models.find((m: any) => m.id === 'cup');
    assert.deepEqual(cup.textures.map((t: any) => t.id), ['t1']);
    assert.equal(cup.textures[0].original_photo_url, null);
  });

  test('queue numbers are never used twice, even after a drawing is deleted', async () => {
    assert.equal(await viewers.deleteModelTexture('t2', 'cup'), true);
    assert.equal(await viewers.deleteModelTexture('t2', 'cup'), false);
    assert.deepEqual(await addDrawing('t3', 'cup', 'museum'), { queueNumber: 3 });
  });

  test('a new PIN signs out displays using the old one', async () => {
    const token = await viewers.createViewerSession('classB');
    assert.equal(await viewers.hasViewerSession(token, 'classB'), true);
    assert.equal(await viewers.hasViewerSession(token, 'museum'), false);
    await viewers.changePin('classB', '123456', 'y');
    assert.equal(await viewers.hasViewerSession(token, 'classB'), false);
    assert.equal(await viewers.getPlainPin('classB'), '123456');
  });

  test('deleting a viewer removes its classes and drawings, and moves its files to the trash', async () => {
    await viewers.deleteViewer('museum');
    for (const table of ['viewers', 'viewer_models', 'model_textures', 'viewer_sessions']) {
      assert.equal(getDb().prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0, table);
    }
    const left = fs
      .readdirSync(storage.getFilesDir(), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile());
    assert.deepEqual(left, []);
    assert.equal(fs.readdirSync(storage.getTrashDir()).length, 2 + 3 * 2);
  });

  test('a viewer holds at most 25 models, because there are 100 markers', async () => {
    await addViewer('big');
    for (let i = 0; i < 25; i++) await addModel(`m${i}`, 'big');
    assert.equal(await viewers.getFreeMarkerIdBase('big'), null);
    await viewers.deleteViewerModel('m3');
    assert.equal(await viewers.getFreeMarkerIdBase('big'), 12);
  });
});

describe('file addresses', () => {
  test('nothing outside the files folder can be reached', () => {
    for (const url of [
      '/files/3d-models/../../claypixels.db',
      '/files/3d-models/%2e%2e/x',
      '/files/../claypixels.db',
      '/files/other/x.png',
      '/files/3d-models',
      '/files/3d-models//x',
      '/files/3d-models/a\\..\\b',
      'https://elsewhere.test/files/3d-models/x.glb',
      '',
      null,
    ]) {
      assert.equal(storage.resolveFileUrl(url), null, String(url));
    }
    assert.ok(storage.resolveFileUrl('/files/3d-models/v/m/a.glb')?.file.startsWith(storage.getFilesDir()));
  });
});

describe('login attempts', () => {
  test('five wrong tries lock, and success clears the count', () => {
    assert.deepEqual([1, 2, 3, 4].map(() => attempts.recordFailure('a')), [4, 3, 2, 1]);
    assert.equal(attempts.isLocked('a'), false);
    assert.equal(attempts.recordFailure('a'), 0);
    assert.equal(attempts.isLocked('a'), true);
    assert.equal(attempts.isLocked('b'), false);
    attempts.clearFailures('a');
    assert.equal(attempts.isLocked('a'), false);
  });

  test('only the last forwarded address is trusted', () => {
    assert.equal(attempts.getClientIp(new Headers({ 'x-forwarded-for': 'made-up, 10.0.0.7' })), '10.0.0.7');
  });
});

test('names typed in by visitors are escaped on worksheets', () => {
  const html = generateTextureTemplate('data:,', '<img src=x>', '<script>alert(1)</script>', null, 'u', 0);
  assert.ok(!html.includes('<img src=x>') && !html.includes('<script>'));
});

test('new PINs have exactly 4 digits', () => {
  for (let i = 0; i < 500; i++) assert.match(viewers.generatePin(), /^\d{4}$/);
});
