import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import type Database from 'better-sqlite3';
import { FILES_PATH } from './file-urls';
import { getDataDir } from './config';
import { openDatabase } from './db-schema';

export const DB_FILE_NAME = 'claypixels.db';

// Kept on globalThis so `next dev` reloads and separate route bundles share one connection.
const globalStore = globalThis as unknown as { claypixelsDb?: Database.Database };

/** The app's database connection, opened on first use (so building the app needs no database). */
export function getDb(): Database.Database {
  if (!globalStore.claypixelsDb) {
    const dir = getDataDir();
    fs.mkdirSync(dir, { recursive: true });
    const db = openDatabase(path.join(dir, DB_FILE_NAME));
    updateFileAddresses(db);
    createFirstStaffAccount(db);
    globalStore.claypixelsDb = db;
  }
  return globalStore.claypixelsDb;
}

const FILE_COLUMNS = {
  viewers: ['logo_url', 'settings'],
  viewer_models: ['model_file_url', 'texture_template_url', 'uv_map_url'],
  model_textures: ['original_photo_url', 'corrected_texture_url'],
};

/** Stored file addresses contain the base path, so rewrite them when the app has moved to another one. */
function updateFileAddresses(db: Database.Database) {
  const readPath = db.prepare("SELECT value FROM app_state WHERE key = 'files_path'").pluck();
  if (readPath.get() === FILES_PATH) return;
  db.transaction(() => {
    const old = readPath.get() as string | undefined;
    if (old && old !== FILES_PATH) {
      // Only addresses on this site: after a letter, dot or slash it is a part of some other address.
      const pattern = new RegExp(`(?<![\\w./-])${old}`, 'g');
      db.function('move_files', (value) => (typeof value === 'string' ? value.replace(pattern, FILES_PATH) : value));
      for (const [table, columns] of Object.entries(FILE_COLUMNS)) {
        db.exec(`UPDATE ${table} SET ${columns.map((column) => `${column} = move_files(${column})`).join(', ')}`);
      }
    }
    db.prepare("INSERT OR REPLACE INTO app_state (key, value) VALUES ('files_path', ?)").run(FILES_PATH);
  }).immediate();
}

/** On a brand-new installation, create the staff login given in STAFF_EMAIL / STAFF_PASSWORD. */
function createFirstStaffAccount(db: Database.Database) {
  const email = process.env.STAFF_EMAIL?.trim();
  const password = process.env.STAFF_PASSWORD;
  if (!email || !password) return;
  if (db.prepare('SELECT 1 FROM staff LIMIT 1').get()) return;
  db.prepare('INSERT OR IGNORE INTO staff (email, password_hash, created_at) VALUES (?, ?, ?)').run(
    email,
    bcrypt.hashSync(password, 12),
    new Date().toISOString()
  );
}

/** Next value of a running number. Safe under concurrent uploads: the update is a single statement. */
export function nextCounterValue(name: string): number {
  const row = getDb()
    .prepare(
      `INSERT INTO counters (name, value) VALUES (?, 1)
       ON CONFLICT(name) DO UPDATE SET value = value + 1
       RETURNING value`
    )
    .get(name) as { value: number };
  return row.value;
}
