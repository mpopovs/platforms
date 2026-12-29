import { NextRequest, NextResponse } from 'next/server';

import { rejectUnlessStaff } from '@/lib/auth';
import { getBaseUrl } from '@/lib/config';
import { buildKlaseWorksheetHtml, isKlaseWorksheetLang } from '@/lib/klase-worksheets';
import { renderWorksheetPdf } from '@/lib/pdf';
import { getPlainPin, getViewerConfig } from '@/lib/viewers';

export const maxDuration = 60; // seconds

/**
 * Re-generate worksheets for an existing classroom (klase) viewer.
 * GET ?lang=lv|en|lt&format=pdf|html&mode=autodetect|standard&template=klase|parent
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ viewerId: string }> }) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const search = request.nextUrl.searchParams;
  const lang = search.get('lang') ?? 'lv';
  if (!isKlaseWorksheetLang(lang)) return NextResponse.json({ error: 'Unsupported language' }, { status: 400 });

  const classroom = await getViewerConfig((await params).viewerId);
  if (!classroom) return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });
  const parentConfig = classroom.parentViewerId && (await getViewerConfig(classroom.parentViewerId));
  if (!parentConfig || !classroom.shortCode) {
    return NextResponse.json({ error: 'Not a classroom viewer' }, { status: 400 });
  }

  // Only known for a while after registration or after "Generate new PIN".
  const plainPin = (await getPlainPin(classroom.id)) ?? undefined;
  const { html } = await buildKlaseWorksheetHtml({
    classroomId: classroom.id,
    shortCode: classroom.shortCode,
    classroomName: classroom.name,
    parentViewerId: parentConfig.id,
    parentConfig,
    baseUrl: getBaseUrl(),
    lang,
    // Registrations via /klase always use autodetect mode
    mode: search.get('mode') === 'standard' ? 'standard' : 'autodetect',
    plainPin,
    // A klase gets its own copy of the layout at registration, editable in its Worksheet Builder.
    // Use that copy by default; template=parent renders the museum viewer's current layout instead.
    worksheetLayout: search.get('template') === 'parent' ? undefined : classroom.settings.worksheetLayout,
  });

  const headers = { 'X-Pin-Included': plainPin ? '1' : '0', 'Cache-Control': 'no-store' };
  if (search.get('format') === 'html') {
    return new NextResponse(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', ...headers } });
  }

  const safeName = classroom.name.replace(/[^a-zA-Z0-9-_ ]/g, '').trim() || 'worksheets';
  return new NextResponse(new Uint8Array(await renderWorksheetPdf(html)), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${safeName}-${lang}.pdf"`,
      ...headers,
    },
  });
}
