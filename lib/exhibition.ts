import { customAlphabet } from 'nanoid';
import { getDb } from './db';
import {
  ExhibitionConfig,
  ExhibitionConfigRow,
  GridLayout,
  ExhibitionCellConfig,
  ExhibitionTunables,
  DEFAULT_EXHIBITION_TUNABLES,
  WaterfallConfig,
  TextureChangeBlinkConfig,
  generateExhibitionConfigId,
  normalizeBackgroundColor,
  normalizeModelScale,
  normalizeRandomTextureTiming,
  normalizeShowConnectionIndicator,
  normalizeTextureChangeBlink,
  normalizeWaterfallConfig,
} from './types/exhibition';

// URL-safe, high-entropy token for the unauthenticated /exhibition show route.
// 32 chars from a 64-char alphabet ~= 192 bits of entropy — effectively unguessable.
const generateToken = customAlphabet(
  '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz',
  32
);

export function generateExhibitionAccessToken(): string {
  return generateToken();
}

type StoredRow = Omit<ExhibitionConfigRow, 'config'> & { config: string };

function rowToConfig(stored: StoredRow): ExhibitionConfig {
  const row: ExhibitionConfigRow = { ...stored, config: JSON.parse(stored.config) };
  return {
    id: row.id,
    name: row.name,
    layout: row.config.layout,
    cells: row.config.cells,
    tunables: { ...DEFAULT_EXHIBITION_TUNABLES, ...row.config.tunables },
    modelScale: normalizeModelScale(row.config.modelScale),
    waterfall: normalizeWaterfallConfig(row.config.waterfall),
    showConnectionIndicator: normalizeShowConnectionIndicator(row.config.showConnectionIndicator),
    backgroundColor: normalizeBackgroundColor(row.config.backgroundColor),
    textureChangeBlink: normalizeTextureChangeBlink(row.config.textureChangeBlink),
    randomTextureTiming: normalizeRandomTextureTiming(row.config.randomTextureTiming),
    accessToken: row.access_token,
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime(),
  };
}

/**
 * Create a new exhibition config. Returns the created config plus its
 * access token (the token is only ever returned here and from
 * regenerateExhibitionAccessToken — callers must persist it themselves if
 * they need to display/copy the show URL again later).
 */
export async function createExhibitionConfig(
  name: string,
  layout: GridLayout,
  cells: ExhibitionCellConfig[],
  tunables: Partial<ExhibitionTunables> = {},
  display: {
    modelScale?: number;
    waterfall?: Partial<WaterfallConfig>;
    showConnectionIndicator?: boolean;
    backgroundColor?: string;
    textureChangeBlink?: Partial<TextureChangeBlinkConfig>;
    randomTextureTiming?: boolean;
  } = {}
): Promise<{ config: ExhibitionConfig; accessToken: string }> {
  const id = generateExhibitionConfigId();
  const accessToken = generateExhibitionAccessToken();
  const now = new Date().toISOString();
  const config: ExhibitionConfigRow['config'] = {
    layout,
    cells,
    tunables: { ...DEFAULT_EXHIBITION_TUNABLES, ...tunables },
    modelScale: normalizeModelScale(display.modelScale),
    waterfall: normalizeWaterfallConfig(display.waterfall),
    showConnectionIndicator: normalizeShowConnectionIndicator(display.showConnectionIndicator),
    backgroundColor: normalizeBackgroundColor(display.backgroundColor),
    textureChangeBlink: normalizeTextureChangeBlink(display.textureChangeBlink),
    randomTextureTiming: normalizeRandomTextureTiming(display.randomTextureTiming),
  };

  const row = getDb()
    .prepare(
      `INSERT INTO exhibition_configs (id, name, config, access_token, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING *`
    )
    .get(id, name, JSON.stringify(config), accessToken, now, now) as StoredRow;
  return { config: rowToConfig(row), accessToken };
}

export async function getExhibitionConfigById(id: string): Promise<ExhibitionConfig | null> {
  const row = getDb().prepare('SELECT * FROM exhibition_configs WHERE id = ?').get(id) as StoredRow | undefined;
  return row ? rowToConfig(row) : null;
}

/**
 * Fetch a config by its public access token — used by the unauthenticated
 * /exhibition show route. Possession of the token IS the authorization.
 */
export async function getExhibitionConfigByToken(accessToken: string): Promise<ExhibitionConfig | null> {
  const row = getDb().prepare('SELECT * FROM exhibition_configs WHERE access_token = ?').get(accessToken) as
    | StoredRow
    | undefined;
  return row ? rowToConfig(row) : null;
}

export async function listExhibitionConfigs(): Promise<ExhibitionConfig[]> {
  const rows = getDb().prepare('SELECT * FROM exhibition_configs ORDER BY updated_at DESC').all() as StoredRow[];
  return rows.map(rowToConfig);
}

/** Update a config's layout/cells/tunables/display settings and/or name. Callers must check the staff login first. */
export async function updateExhibitionConfig(
  id: string,
  updates: {
    name?: string;
    layout?: GridLayout;
    cells?: ExhibitionCellConfig[];
    tunables?: Partial<ExhibitionTunables>;
    modelScale?: number;
    waterfall?: Partial<WaterfallConfig>;
    showConnectionIndicator?: boolean;
    backgroundColor?: string;
    textureChangeBlink?: Partial<TextureChangeBlinkConfig>;
    randomTextureTiming?: boolean;
  }
): Promise<ExhibitionConfig | null> {
  const existing = await getExhibitionConfigById(id);
  if (!existing) return null;

  let config: ExhibitionConfigRow['config'] | null = null;
  if (
    updates.layout ||
    updates.cells ||
    updates.tunables ||
    updates.modelScale !== undefined ||
    updates.waterfall ||
    updates.showConnectionIndicator !== undefined ||
    updates.backgroundColor !== undefined ||
    updates.textureChangeBlink ||
    updates.randomTextureTiming !== undefined
  ) {
    config = {
      layout: updates.layout ?? existing.layout,
      cells: updates.cells ?? existing.cells,
      tunables: { ...existing.tunables, ...updates.tunables },
      modelScale: updates.modelScale !== undefined ? normalizeModelScale(updates.modelScale) : existing.modelScale,
      waterfall: updates.waterfall ? normalizeWaterfallConfig(updates.waterfall) : existing.waterfall,
      showConnectionIndicator:
        updates.showConnectionIndicator !== undefined
          ? normalizeShowConnectionIndicator(updates.showConnectionIndicator)
          : existing.showConnectionIndicator,
      backgroundColor:
        updates.backgroundColor !== undefined ? normalizeBackgroundColor(updates.backgroundColor) : existing.backgroundColor,
      textureChangeBlink: updates.textureChangeBlink
        ? normalizeTextureChangeBlink(updates.textureChangeBlink)
        : existing.textureChangeBlink,
      randomTextureTiming:
        updates.randomTextureTiming !== undefined
          ? normalizeRandomTextureTiming(updates.randomTextureTiming)
          : existing.randomTextureTiming,
    };
  }

  const row = getDb()
    .prepare(
      `UPDATE exhibition_configs
       SET name = COALESCE(?, name), config = COALESCE(?, config), updated_at = ?
       WHERE id = ? RETURNING *`
    )
    .get(updates.name ?? null, config && JSON.stringify(config), new Date().toISOString(), id) as StoredRow;
  return rowToConfig(row);
}

/** Issues a new access token, invalidating the old show URL. Callers must check the staff login first. */
export async function regenerateExhibitionAccessToken(id: string): Promise<string> {
  const accessToken = generateExhibitionAccessToken();
  getDb().prepare('UPDATE exhibition_configs SET access_token = ? WHERE id = ?').run(accessToken, id);
  return accessToken;
}

/** Callers must check the staff login first. */
export async function deleteExhibitionConfig(id: string): Promise<void> {
  getDb().prepare('DELETE FROM exhibition_configs WHERE id = ?').run(id);
}
