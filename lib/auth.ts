import { BASE_PATH } from '@/lib/base-path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { secureCookies } from './config';
import { getDb } from './db';

export const STAFF_COOKIE = 'staff_session';
const STAFF_SESSION_SECONDS = 60 * 60 * 24 * 14;
export const MIN_PASSWORD_LENGTH = 10;

export type Staff = { id: number; email: string };

/** Only a hash of each session token is stored, so a leaked backup can't be used to sign in. */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function newToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/** The signed-in staff member, or null. Every staff page, action and route must check this. */
export async function getStaff(): Promise<Staff | null> {
  const token = (await cookies()).get(STAFF_COOKIE)?.value;
  if (!token) return null;
  const row = getDb()
    .prepare(
      `SELECT s.id, s.email FROM staff_sessions ss JOIN staff s ON s.id = ss.staff_id
       WHERE ss.token_hash = ? AND ss.expires_at > ?`
    )
    .get(hashToken(token), Date.now()) as Staff | undefined;
  return row ?? null;
}

/** For API routes: a 401 response when nobody is signed in, otherwise null. */
export async function rejectUnlessStaff(): Promise<NextResponse | null> {
  return (await getStaff()) ? null : NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

// Compared against when the email is unknown, so both cases take equally long.
let dummyHash: string | undefined;

export async function checkPassword(email: string, password: string): Promise<Staff | null> {
  const row = getDb().prepare('SELECT id, email, password_hash FROM staff WHERE email = ?').get(email) as
    | (Staff & { password_hash: string })
    | undefined;
  const ok = await bcrypt.compare(password, row?.password_hash ?? (dummyHash ??= bcrypt.hashSync(newToken(), 12)));
  return row && ok ? { id: row.id, email: row.email } : null;
}

export async function startStaffSession(staffId: number): Promise<void> {
  const token = newToken();
  const db = getDb();
  db.prepare('DELETE FROM staff_sessions WHERE expires_at <= ?').run(Date.now());
  db.prepare('INSERT INTO staff_sessions (token_hash, staff_id, expires_at) VALUES (?, ?, ?)').run(
    hashToken(token),
    staffId,
    Date.now() + STAFF_SESSION_SECONDS * 1000
  );
  (await cookies()).set(STAFF_COOKIE, token, {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: 'lax',
    maxAge: STAFF_SESSION_SECONDS,
    path: BASE_PATH || '/',
  });
}

export async function endStaffSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(STAFF_COOKIE)?.value;
  if (token) getDb().prepare('DELETE FROM staff_sessions WHERE token_hash = ?').run(hashToken(token));
  store.delete({ name: STAFF_COOKIE, path: BASE_PATH || '/' });
}

/** Change a password and sign out every other browser using the account. */
export async function changePassword(staffId: number, newPassword: string): Promise<void> {
  const hash = await bcrypt.hash(newPassword, 12);
  const db = getDb();
  db.transaction(() => {
    db.prepare('UPDATE staff SET password_hash = ? WHERE id = ?').run(hash, staffId);
    db.prepare('DELETE FROM staff_sessions WHERE staff_id = ?').run(staffId);
  })();
  await startStaffSession(staffId);
}
