/**
 * Create a staff login, or give an existing one a new password:
 *   pnpm create-staff name@museum.example
 * Prints a random password. Staff can change it from the account menu.
 */
import bcrypt from 'bcryptjs';
import { newToken } from '../lib/auth';
import { getDb } from '../lib/db';

async function main() {
  const email = process.argv[2]?.trim();
  if (!email?.includes('@')) throw new Error('Usage: pnpm create-staff name@museum.example');

  const password = newToken().slice(0, 16);
  const hash = await bcrypt.hash(password, 12);
  const db = getDb();
  db.transaction(() => {
    db.prepare(
      `INSERT INTO staff (email, password_hash, created_at) VALUES (?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash`
    ).run(email, hash, new Date().toISOString());
    db.prepare('DELETE FROM staff_sessions WHERE staff_id = (SELECT id FROM staff WHERE email = ?)').run(email);
  })();
  console.log(`Sign in at /login with\n  email:    ${email}\n  password: ${password}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
