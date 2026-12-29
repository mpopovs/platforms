/**
 * Back up the database and uploaded files to BACKUP_DIR.
 *   pnpm backup          once
 *   pnpm backup --loop   every night at 02:30 (and at once if the newest backup is over a day old)
 */
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getDataDir } from '../lib/config';
import { DB_FILE_NAME } from '../lib/db';
import { getBackupDir, listDatabaseBackups, makeBackup } from '../lib/backup';

async function backUp() {
  if (!existsSync(path.join(getDataDir(), DB_FILE_NAME))) {
    console.log('Nothing to back up yet: the app has not been used.');
    return;
  }
  const { database, files, emptied } = await makeBackup();
  console.log(`${new Date().toISOString()} Backed up ${database}, ${files} new files, ${emptied} old files removed`);
}

async function newestIsOlderThanADay(): Promise<boolean> {
  const [newest] = await listDatabaseBackups();
  if (!newest) return true;
  return Date.now() - (await fs.stat(path.join(getBackupDir(), 'db', newest))).mtimeMs > 24 * 60 * 60 * 1000;
}

function msUntilNight(): number {
  const next = new Date();
  next.setHours(2, 30, 0, 0);
  if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1);
  return next.getTime() - Date.now();
}

async function main() {
  if (!process.argv.includes('--loop')) return backUp();
  const attempt = () => backUp().catch((error) => console.error('BACKUP FAILED:', error));
  if (await newestIsOlderThanADay()) await attempt();
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, msUntilNight()));
    await attempt();
  }
}

main().catch((error) => {
  console.error('BACKUP FAILED:', error);
  process.exit(1);
});
