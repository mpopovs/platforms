import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import type Database from 'better-sqlite3';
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
    createFirstStaffAccount(db);
    globalStore.claypixelsDb = db;
  }
  return globalStore.claypixelsDb;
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
