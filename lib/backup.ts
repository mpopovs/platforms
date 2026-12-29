import fs from 'node:fs/promises';
import path from 'node:path';
import Database from 'better-sqlite3';
import { getDataDir } from './config';
import { DB_FILE_NAME } from './db';
import { getFilesDir, getTrashDir } from './storage';

/**
 * Backups live in BACKUP_DIR:
 *   db/claypixels-<time>.db   a full copy of the database per backup, the newest 14 are kept
 *   files/...                 one copy of every uploaded file (files never change once saved)
 *
 * Files deleted in the app stay in the trash and in the backup for 30 days, which
 * is longer than any database copy that could still refer to them.
 */

const KEEP_DATABASES = 14;
const KEEP_TRASH_MS = 30 * 24 * 60 * 60 * 1000;
const DB_COPY = /^claypixels-[\dT-]+\.db$/;

export function getBackupDir(): string {
  return path.resolve(process.env.BACKUP_DIR || './data-backup');
}

async function listFiles(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { recursive: true, withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && !entry.name.endsWith('.part'))
      .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)));
  } catch (error: any) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

/** Copy files that aren't at the destination yet. Returns how many were copied. */
async function copyNewFiles(from: string, to: string): Promise<number> {
  const existing = new Set(await listFiles(to));
  let copied = 0;
  for (const file of await listFiles(from)) {
    if (existing.has(file)) continue;
    const target = path.join(to, file);
    await fs.mkdir(path.dirname(target), { recursive: true });
    try {
      await fs.copyFile(path.join(from, file), `${target}.part`);
    } catch (error: any) {
      if (error.code === 'ENOENT') continue; // Deleted in the app a moment ago.
      throw error;
    }
    await fs.rename(`${target}.part`, target);
    copied++;
  }
  return copied;
}

/** Names of the database copies, newest first. */
export async function listDatabaseBackups(): Promise<string[]> {
  const names = await listFiles(path.join(getBackupDir(), 'db'));
  return names.filter((name) => DB_COPY.test(name)).sort().reverse();
}

async function emptyOldTrash(): Promise<number> {
  const expired = new Set<string>();
  for (const name of await listFiles(getTrashDir())) {
    const file = path.join(getTrashDir(), name);
    if (Date.now() - (await fs.stat(file)).mtimeMs < KEEP_TRASH_MS) continue;
    expired.add(name);
    await fs.rm(file);
  }
  if (expired.size === 0) return 0;
  // Trashed files are named <bucket>_<file name>.
  const mirror = path.join(getBackupDir(), 'files');
  for (const file of await listFiles(mirror)) {
    if (expired.has(`${file.split(path.sep)[0]}_${path.basename(file)}`)) await fs.rm(path.join(mirror, file));
  }
  return expired.size;
}

/** Make a backup while the app keeps running. */
export async function makeBackup(): Promise<{ database: string; files: number; emptied: number }> {
  const source = path.join(getDataDir(), DB_FILE_NAME);
  await fs.access(source);
  const dbDir = path.join(getBackupDir(), 'db');
  await fs.mkdir(dbDir, { recursive: true });

  // The database goes first, so that every file it mentions is there to be copied after it.
  const name = `claypixels-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.db`;
  const temporary = path.join(dbDir, `${name}.part`);
  const live = new Database(source, { readonly: true });
  try {
    await live.backup(temporary);
  } finally {
    live.close();
  }
  const copy = new Database(temporary);
  try {
    copy.pragma('journal_mode = DELETE');
    const result = copy.pragma('integrity_check', { simple: true });
    if (result !== 'ok') throw new Error(`The database copy is damaged: ${result}`);
  } finally {
    copy.close();
  }
  await fs.rename(temporary, path.join(dbDir, name));

  const files = await copyNewFiles(getFilesDir(), path.join(getBackupDir(), 'files'));
  for (const old of (await listDatabaseBackups()).slice(KEEP_DATABASES)) await fs.rm(path.join(dbDir, old));
  return { database: name, files, emptied: await emptyOldTrash() };
}

/** Put a backup back. The app must be stopped. The current database is kept beside it, renamed. */
export async function restoreBackup(name: string): Promise<{ database: string; files: number; previous: string | null }> {
  const backups = await listDatabaseBackups();
  const database = name === 'latest' ? backups[0] : name;
  if (!database || !backups.includes(database)) {
    throw new Error(`No such backup: ${name}\nAvailable:\n${backups.map((b) => `  ${b}`).join('\n') || '  (none)'}`);
  }

  const target = path.join(getDataDir(), DB_FILE_NAME);
  await fs.mkdir(getDataDir(), { recursive: true });
  await fs.copyFile(path.join(getBackupDir(), 'db', database), `${target}.part`);

  let previous: string | null = `${target}.before-restore-${Date.now()}`;
  for (const suffix of ['-wal', '-shm', '']) {
    try {
      await fs.rename(target + suffix, previous + suffix);
    } catch (error: any) {
      if (error.code !== 'ENOENT') throw error;
      if (suffix === '') previous = null;
    }
  }
  await fs.rename(`${target}.part`, target);
  return { database, files: await copyNewFiles(path.join(getBackupDir(), 'files'), getFilesDir()), previous };
}
