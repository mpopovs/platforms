import crypto from 'node:crypto';
import { ARUCO_MARKER_COUNT } from './aruco-markers';
import { getStaff, hashToken, newToken } from './auth';
import { getBaseUrl } from './config';
import { getDb, nextCounterValue } from './db';
import { createShortUploadUrl, generateShortCode } from './short-links';
import { trashFiles } from './storage';
import type {
  ModelTextureRow,
  ViewerConfig,
  ViewerModelRow,
  ViewerModelWithAllTextures,
  ViewerModelWithTexture,
  ViewerRow,
  ViewerSettings,
} from './types/viewer';

const now = () => new Date().toISOString();

// ─── Viewers ────────────────────────────────────────────────────────────────

type StoredViewer = Omit<ViewerRow, 'settings'> & { settings: string };

function toViewerConfig(row: StoredViewer): ViewerConfig {
  return {
    id: row.id,
    name: row.name,
    pin: row.pin_hash,
    shortCode: row.short_code ?? undefined,
    logo_url: row.logo_url,
    parentViewerId: row.parent_viewer_id ?? null,
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime(),
    settings: JSON.parse(row.settings),
  };
}

/** The part of a viewer that may be sent to browsers: everything except the PIN hash. */
export function withoutPin(config: ViewerConfig): Omit<ViewerConfig, 'pin'> {
  const { pin: _pin, ...rest } = config;
  return rest;
}

export async function getViewerConfig(viewerId: string): Promise<ViewerConfig | null> {
  const row = getDb().prepare('SELECT * FROM viewers WHERE id = ?').get(viewerId) as StoredViewer | undefined;
  return row ? toViewerConfig(row) : null;
}

export async function getViewerConfigByShortCode(shortCode: string): Promise<ViewerConfig | null> {
  const row = getDb().prepare('SELECT * FROM viewers WHERE short_code = ?').get(shortCode) as StoredViewer | undefined;
  return row ? toViewerConfig(row) : null;
}

export async function getAllViewerConfigs(): Promise<ViewerConfig[]> {
  const rows = getDb().prepare('SELECT * FROM viewers ORDER BY created_at DESC').all() as StoredViewer[];
  return rows.map(toViewerConfig);
}

/** A short code not used by any viewer or model yet. */
export async function newShortCode(): Promise<string> {
  const taken = getDb().prepare(
    'SELECT 1 FROM viewers WHERE short_code = @code UNION SELECT 1 FROM viewer_models WHERE short_code = @code'
  );
  let code = generateShortCode();
  while (taken.get({ code })) code = generateShortCode();
  return code;
}

export async function createViewer(config: {
  id: string;
  name: string;
  pinHash: string;
  shortCode: string;
  logoUrl?: string | null;
  parentViewerId?: string | null;
  settings: ViewerSettings;
}): Promise<void> {
  getDb()
    .prepare(
      `INSERT INTO viewers (id, name, pin_hash, short_code, logo_url, parent_viewer_id, settings, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      config.id,
      config.name,
      config.pinHash,
      config.shortCode,
      config.logoUrl ?? null,
      config.parentViewerId ?? null,
      JSON.stringify(config.settings),
      now(),
      now()
    );
}

export async function updateViewer(
  viewerId: string,
  changes: { name?: string; logoUrl?: string | null; settings?: ViewerSettings }
): Promise<void> {
  const db = getDb();
  db.transaction(() => {
    if (changes.name !== undefined) db.prepare('UPDATE viewers SET name = ? WHERE id = ?').run(changes.name, viewerId);
    if (changes.logoUrl !== undefined)
      db.prepare('UPDATE viewers SET logo_url = ? WHERE id = ?').run(changes.logoUrl, viewerId);
    if (changes.settings !== undefined)
      db.prepare('UPDATE viewers SET settings = ? WHERE id = ?').run(JSON.stringify(changes.settings), viewerId);
    db.prepare('UPDATE viewers SET updated_at = ? WHERE id = ?').run(now(), viewerId);
  })();
}

/** Set or remove a viewer's logo. The old file is kept while a class (which starts with the same logo) still uses it. */
export async function setViewerLogo(viewerId: string, logoUrl: string | null): Promise<void> {
  const before = (await getViewerConfig(viewerId))?.logo_url;
  await updateViewer(viewerId, { logoUrl });
  if (before && before !== logoUrl) await trashUnusedLogo(before);
}

async function trashUnusedLogo(logoUrl: string): Promise<void> {
  if (!getDb().prepare('SELECT 1 FROM viewers WHERE logo_url = ?').get(logoUrl)) await trashFiles([logoUrl]);
}

/** Addresses of every file belonging to these models, including their textures. */
function filesOfModels(modelIds: string[]): string[] {
  const db = getDb();
  return modelIds.flatMap((id) => {
    const model = db.prepare('SELECT * FROM viewer_models WHERE id = ?').get(id) as ViewerModelRow;
    const textures = db.prepare('SELECT * FROM model_textures WHERE model_id = ?').all(id) as ModelTextureRow[];
    return [
      model.model_file_url,
      model.texture_template_url,
      model.uv_map_url,
      ...textures.flatMap((t) => [t.original_photo_url, t.corrected_texture_url]),
    ].filter((url): url is string => !!url);
  });
}

/** Delete a viewer with its models, drawings and classes. */
export async function deleteViewer(viewerId: string): Promise<void> {
  const db = getDb();
  const config = await getViewerConfig(viewerId);
  if (!config) return;
  const models = db.prepare('SELECT id FROM viewer_models WHERE viewer_id = ?').all(viewerId) as { id: string }[];
  const files = filesOfModels(models.map((m) => m.id));
  db.prepare('DELETE FROM viewers WHERE id = ?').run(viewerId);
  await trashFiles(files);
  if (config.logo_url) await trashUnusedLogo(config.logo_url);
}

// ─── PINs and viewer sessions ───────────────────────────────────────────────

const PLAIN_PIN_MS = 30 * 24 * 60 * 60 * 1000;
export const VIEWER_COOKIE = 'viewer_session';
export const VIEWER_SESSION_SECONDS = 60 * 60 * 24 * 30;

/** Wrong PINs are counted per viewer and per address, wherever the PIN is typed in. */
export function pinAttemptKey(viewerId: string, ip: string): string {
  return `viewer:${viewerId}:${ip}`;
}

export function generatePin(): string {
  return crypto.randomInt(0, 10_000).toString().padStart(4, '0');
}

/** Keep a readable PIN for 30 days, so staff can look it up and print it on worksheets. */
export async function rememberPlainPin(viewerId: string, pin: string): Promise<void> {
  getDb()
    .prepare('UPDATE viewers SET plain_pin = ?, plain_pin_expires_at = ? WHERE id = ?')
    .run(pin, Date.now() + PLAIN_PIN_MS, viewerId);
}

export async function getPlainPin(viewerId: string): Promise<string | null> {
  const db = getDb();
  db.prepare('UPDATE viewers SET plain_pin = NULL, plain_pin_expires_at = NULL WHERE plain_pin_expires_at <= ?').run(
    Date.now()
  );
  const row = db.prepare('SELECT plain_pin FROM viewers WHERE id = ?').get(viewerId) as
    | { plain_pin: string | null }
    | undefined;
  return row?.plain_pin ?? null;
}

/** Set a new PIN and sign out every display that used the old one. */
export async function changePin(viewerId: string, pin: string, pinHash: string): Promise<void> {
  const db = getDb();
  db.prepare('UPDATE viewers SET pin_hash = ?, updated_at = ? WHERE id = ?').run(pinHash, now(), viewerId);
  db.prepare('DELETE FROM viewer_sessions WHERE viewer_id = ?').run(viewerId);
  await rememberPlainPin(viewerId, pin);
}

export async function createViewerSession(viewerId: string): Promise<string> {
  const token = newToken();
  const db = getDb();
  db.prepare('DELETE FROM viewer_sessions WHERE expires_at <= ?').run(Date.now());
  db.prepare('INSERT INTO viewer_sessions (token_hash, viewer_id, expires_at) VALUES (?, ?, ?)').run(
    hashToken(token),
    viewerId,
    Date.now() + VIEWER_SESSION_SECONDS * 1000
  );
  return token;
}

export async function hasViewerSession(token: string | undefined, viewerId: string): Promise<boolean> {
  if (!token) return false;
  return !!getDb()
    .prepare('SELECT 1 FROM viewer_sessions WHERE token_hash = ? AND viewer_id = ? AND expires_at > ?')
    .get(hashToken(token), viewerId, Date.now());
}

/**
 * Whether a browser may load a viewer's drawings. Museum viewers are shown
 * publicly (also in Exhibition Grid, which has no PIN); a class's drawings
 * need that class's PIN or a staff login.
 */
export async function mayLoadDrawings(config: ViewerConfig, sessionToken: string | undefined): Promise<boolean> {
  if (!config.parentViewerId) return true;
  return (await hasViewerSession(sessionToken, config.id)) || !!(await getStaff());
}

// ─── 3D models ──────────────────────────────────────────────────────────────

type StoredModel = Omit<ViewerModelRow, 'qr_code_data' | 'qr_code_image_url'>;

/** The upload address is built here, so it follows PUBLIC_URL if the site moves to another address. */
function toModel(row: StoredModel): ViewerModelRow {
  return {
    ...row,
    qr_code_data: row.short_code
      ? createShortUploadUrl(getBaseUrl(), row.short_code)
      : `${getBaseUrl()}/upload/${row.viewer_id}/${row.id}`,
    qr_code_image_url: null,
  };
}

/** The first of a model's four worksheet corner markers. */
export function getMarkerIdBase(model: Pick<ViewerModelRow, 'marker_id_base' | 'order_index'>): number {
  return model.marker_id_base ?? model.order_index * 4;
}

export async function getViewerModels(viewerId: string): Promise<ViewerModelRow[]> {
  const rows = getDb()
    .prepare('SELECT * FROM viewer_models WHERE viewer_id = ? ORDER BY order_index, created_at')
    .all(viewerId) as StoredModel[];
  return rows.map(toModel);
}

export async function getViewerModel(modelId: string): Promise<ViewerModelRow | null> {
  const row = getDb().prepare('SELECT * FROM viewer_models WHERE id = ?').get(modelId) as StoredModel | undefined;
  return row ? toModel(row) : null;
}

export async function getViewerModelByShortCode(shortCode: string): Promise<ViewerModelRow | null> {
  const row = getDb().prepare('SELECT * FROM viewer_models WHERE short_code = ?').get(shortCode) as
    | StoredModel
    | undefined;
  return row ? toModel(row) : null;
}

/**
 * Each model gets four worksheet corner markers of its own, which is how a
 * photographed worksheet finds its model. Numbers after the highest one in use
 * come first, so worksheets of a deleted model aren't mistaken for a new one.
 * Null when all 25 sets are taken.
 */
export async function getFreeMarkerIdBase(viewerId: string): Promise<number | null> {
  const used = (await getViewerModels(viewerId)).map(getMarkerIdBase);
  const next = Math.max(-4, ...used) + 4;
  if (next + 3 < ARUCO_MARKER_COUNT) return next;
  for (let base = 0; base + 3 < ARUCO_MARKER_COUNT; base += 4) if (!used.includes(base)) return base;
  return null;
}

/** Add a model at the end of a viewer. */
export async function createViewerModel(model: {
  id: string;
  viewerId: string;
  name: string;
  fileUrl: string;
  shortCode: string;
  markerIdBase: number;
}): Promise<void> {
  getDb()
    .prepare(
      `INSERT INTO viewer_models (id, viewer_id, name, model_file_url, order_index, short_code, marker_id_base, created_at, updated_at)
       SELECT @id, @viewerId, @name, @fileUrl, COALESCE(MAX(order_index), -1) + 1, @shortCode, @markerIdBase, @now, @now
       FROM viewer_models WHERE viewer_id = @viewerId`
    )
    .run({ ...model, now: now() });
}

const UPDATABLE_MODEL_COLUMNS = ['name', 'model_file_url', 'uv_map_url'] as const;

/** Change a model. A file that is replaced or removed goes to the trash. */
export async function updateViewerModel(
  modelId: string,
  changes: Partial<Pick<ViewerModelRow, (typeof UPDATABLE_MODEL_COLUMNS)[number]>>
): Promise<void> {
  const db = getDb();
  const before = await getViewerModel(modelId);
  if (!before) throw new Error('Model not found');
  const replaced: Array<string | null | undefined> = [];
  db.transaction(() => {
    for (const column of UPDATABLE_MODEL_COLUMNS) {
      if (changes[column] === undefined) continue;
      db.prepare(`UPDATE viewer_models SET ${column} = ?, updated_at = ? WHERE id = ?`).run(
        changes[column],
        now(),
        modelId
      );
      if (column !== 'name' && before[column] !== changes[column]) replaced.push(before[column]);
    }
  })();
  await trashFiles(replaced);
}

export async function deleteViewerModel(modelId: string): Promise<void> {
  const files = filesOfModels([modelId]);
  getDb().prepare('DELETE FROM viewer_models WHERE id = ?').run(modelId);
  await trashFiles(files);
}

// ─── Drawings (textures) ────────────────────────────────────────────────────

// Newest first; the id settles ties so the order never flips between two calls.
const NEWEST_FIRST = 'ORDER BY uploaded_at DESC, id DESC';

function withoutOriginal(texture: ModelTextureRow): ModelTextureRow {
  return { ...texture, original_photo_url: null };
}

/** All drawings of a model, newest first, optionally only those uploaded through one viewer. For staff. */
export async function getModelTextures(modelId: string, sourceViewerId?: string | null): Promise<ModelTextureRow[]> {
  const db = getDb();
  return (
    sourceViewerId
      ? db
          .prepare(`SELECT * FROM model_textures WHERE model_id = ? AND upload_source_viewer_id = ? ${NEWEST_FIRST}`)
          .all(modelId, sourceViewerId)
      : db.prepare(`SELECT * FROM model_textures WHERE model_id = ? ${NEWEST_FIRST}`).all(modelId)
  ) as ModelTextureRow[];
}

/**
 * A viewer's models, each with its newest drawing. A class viewer shows the
 * museum viewer's models with the class's own drawings; until the class has
 * uploaded one for a model, the newest drawing by anyone is shown instead.
 * Models with the newest drawings come first.
 */
export async function getViewerModelsWithTextures(config: ViewerConfig): Promise<ViewerModelWithTexture[]> {
  const db = getDb();
  const newest = db.prepare(`SELECT * FROM model_textures WHERE model_id = ? ${NEWEST_FIRST} LIMIT 1`);
  const newestOfClass = db.prepare(
    `SELECT * FROM model_textures WHERE model_id = ? AND upload_source_viewer_id = ? ${NEWEST_FIRST} LIMIT 1`
  );

  const models = (await getViewerModels(config.parentViewerId ?? config.id)).map((model): ViewerModelWithTexture => {
    const texture = ((config.parentViewerId && newestOfClass.get(model.id, config.id)) || newest.get(model.id)) as
      | ModelTextureRow
      | undefined;
    return texture ? { ...model, latest_texture: withoutOriginal(texture) } : model;
  });

  return models.sort((a, b) => {
    const uploadedA = a.latest_texture?.uploaded_at ?? '';
    const uploadedB = b.latest_texture?.uploaded_at ?? '';
    return uploadedB.localeCompare(uploadedA) || a.order_index - b.order_index;
  });
}

/** A viewer's models with all their drawings; for a class viewer, only the drawings of that class. */
export async function getViewerModelsWithAllTextures(config: ViewerConfig): Promise<ViewerModelWithAllTextures[]> {
  const models = await getViewerModels(config.parentViewerId ?? config.id);
  return Promise.all(
    models.map(async (model) => ({
      ...model,
      textures: (await getModelTextures(model.id, config.parentViewerId ? config.id : null)).map(withoutOriginal),
    }))
  );
}

/** Record an uploaded drawing and give it the next queue number. */
export async function createModelTexture(texture: {
  id: string;
  modelId: string;
  originalPhotoUrl: string | null;
  correctedTextureUrl: string;
  sourceViewerId: string;
}): Promise<{ queueNumber: number }> {
  const db = getDb();
  return db
    .transaction(() => {
      const queueNumber = nextCounterValue('queue_number');
      db.prepare(
        `INSERT INTO model_textures
           (id, model_id, original_photo_url, corrected_texture_url, upload_source_viewer_id, queue_number, uploaded_at, processed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        texture.id,
        texture.modelId,
        texture.originalPhotoUrl,
        texture.correctedTextureUrl,
        texture.sourceViewerId,
        queueNumber,
        now(),
        now()
      );
      return { queueNumber };
    })
    .immediate();
}

/** Returns false when the model has no such drawing. */
export async function moveModelTexture(textureId: string, fromModelId: string, toModelId: string): Promise<boolean> {
  return (
    getDb()
      .prepare('UPDATE model_textures SET model_id = ? WHERE id = ? AND model_id = ?')
      .run(toModelId, textureId, fromModelId).changes === 1
  );
}

/** Returns false when the model has no such drawing. */
export async function deleteModelTexture(textureId: string, modelId: string): Promise<boolean> {
  const deleted = getDb()
    .prepare('DELETE FROM model_textures WHERE id = ? AND model_id = ? RETURNING *')
    .get(textureId, modelId) as ModelTextureRow | undefined;
  if (!deleted) return false;
  await trashFiles([deleted.original_photo_url, deleted.corrected_texture_url]);
  return true;
}
