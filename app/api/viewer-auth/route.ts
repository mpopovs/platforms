import { NextRequest, NextResponse } from 'next/server';

import bcrypt from 'bcryptjs';
import { BASE_PATH } from '@/lib/base-path';
import { secureCookies } from '@/lib/config';
import { clearFailures, getClientIp, isLocked, recordFailure } from '@/lib/login-attempts';
import { createViewerSession, getViewerConfig, pinAttemptKey, VIEWER_COOKIE, VIEWER_SESSION_SECONDS } from '@/lib/viewers';

const LOCKED = { error: 'Too many failed attempts. Please try again in 15 minutes.' };

/** POST { viewerId, pin }: unlock a display with its PIN. */
export async function POST(request: NextRequest) {
  const { viewerId, pin } = await request.json();
  if (typeof viewerId !== 'string' || typeof pin !== 'string') {
    return NextResponse.json({ error: 'viewerId and pin are required' }, { status: 400 });
  }

  const config = await getViewerConfig(viewerId);
  if (!config) return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });

  const attemptKey = pinAttemptKey(viewerId, getClientIp(request.headers));
  if (isLocked(attemptKey)) return NextResponse.json(LOCKED, { status: 429 });

  if (!(await bcrypt.compare(pin, config.pin))) {
    const remainingAttempts = recordFailure(attemptKey);
    if (remainingAttempts === 0) return NextResponse.json(LOCKED, { status: 429 });
    return NextResponse.json(
      {
        error: `Invalid PIN. ${remainingAttempts} attempt${remainingAttempts !== 1 ? 's' : ''} remaining.`,
        remainingAttempts,
      },
      { status: 401 }
    );
  }

  clearFailures(attemptKey);
  const response = NextResponse.json({ success: true, viewerId });
  response.cookies.set(VIEWER_COOKIE, await createViewerSession(viewerId), {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: 'lax',
    maxAge: VIEWER_SESSION_SECONDS,
    path: BASE_PATH || '/',
  });
  return response;
}
