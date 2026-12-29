/**
 * Put a backup back. Stop the app first.
 *   pnpm restore                                 list the backups
 *   pnpm restore latest
 *   pnpm restore claypixels-2027-01-31T02-30-00.db
 */
import { listDatabaseBackups, restoreBackup } from '../lib/backup';

async function main() {
  const name = process.argv[2];
  if (!name) {
    console.log((await listDatabaseBackups()).join('\n') || 'There are no backups yet.');
    return;
  }
  const { database, files, previous } = await restoreBackup(name);
  console.log(`Restored ${database} and ${files} missing files.`);
  if (previous) console.log(`The database that was there before is kept as ${previous}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
