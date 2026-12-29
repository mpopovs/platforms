import { NextRequest, NextResponse } from 'next/server';

import bcrypt from 'bcryptjs';
import { buildClassWorksheetPdf, isKlaseWorksheetLang } from '@/lib/klase-worksheets';
import { clearFailures, getClientIp, isLocked, recordFailure } from '@/lib/login-attempts';
import { getViewerConfigByShortCode, pinAttemptKey } from '@/lib/viewers';

export const maxDuration = 60;

/** POST { shortCode, pin, lang }: a class's worksheets as a PDF, for the teacher who has its PIN. */
export async function POST(request: NextRequest) {
  const { shortCode, pin, lang } = await request.json();
  const classroom = typeof shortCode === 'string' ? await getViewerConfigByShortCode(shortCode) : null;
  if (!classroom?.parentViewerId || typeof pin !== 'string') {
    return NextResponse.json({ error: 'Class not found' }, { status: 404 });
  }

  const attemptKey = pinAttemptKey(classroom.id, getClientIp(request.headers));
  if (isLocked(attemptKey)) return NextResponse.json({ error: 'Too many failed attempts' }, { status: 429 });
  if (!(await bcrypt.compare(pin, classroom.pin))) {
    recordFailure(attemptKey);
    return NextResponse.json({ error: 'Invalid PIN' }, { status: 401 });
  }
  clearFailures(attemptKey);

  const pdf = await buildClassWorksheetPdf(classroom, isKlaseWorksheetLang(lang) ? lang : 'en', 'autodetect', pin);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="worksheets.pdf"',
      'Cache-Control': 'no-store',
    },
  });
}
