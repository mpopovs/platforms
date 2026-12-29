import { getDb } from './db';

const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
/** Failures older than this are forgotten. */
const FORGET_MS = 24 * 60 * 60 * 1000;

type AttemptRow = { count: number; locked_until: number | null; last_attempt: number };

/**
 * The visitor's address. The reverse proxy in front of the app appends the
 * address it saw, so only the last entry can be trusted.
 */
export function getClientIp(headers: Headers): string {
  return headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown';
}

export function isLocked(key: string): boolean {
  const row = getDb().prepare('SELECT * FROM login_attempts WHERE key = ?').get(key) as AttemptRow | undefined;
  return !!row?.locked_until && row.locked_until > Date.now();
}

/** Count a failed attempt. Returns how many tries are left before a 15-minute lock (0 = locked now). */
export function recordFailure(key: string): number {
  const db = getDb();
  return db
    .transaction(() => {
      const now = Date.now();
      db.prepare('DELETE FROM login_attempts WHERE last_attempt < ?').run(now - FORGET_MS);
      const row = db.prepare('SELECT * FROM login_attempts WHERE key = ?').get(key) as AttemptRow | undefined;
      const lockExpired = !!row?.locked_until && row.locked_until <= now;
      const count = (row && !lockExpired ? row.count : 0) + 1;
      const lockedUntil = count >= MAX_ATTEMPTS ? now + LOCK_MS : null;
      db.prepare(
        `INSERT INTO login_attempts (key, count, locked_until, last_attempt) VALUES (?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET count = excluded.count, locked_until = excluded.locked_until, last_attempt = excluded.last_attempt`
      ).run(key, count, lockedUntil, now);
      return Math.max(0, MAX_ATTEMPTS - count);
    })
    .immediate();
}

export function clearFailures(key: string): void {
  getDb().prepare('DELETE FROM login_attempts WHERE key = ?').run(key);
}
