import { NextRequest, NextResponse } from 'next/server';
import { createClient as createServiceClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { getViewerConfig } from '@/lib/viewers';
import { buildKlaseWorksheetHtml, KLASE_WORKSHEET_LANGS } from '@/lib/klase-worksheets';
import { renderWorksheetPdf } from '@/lib/pdf';
import { redis } from '@/lib/redis';
import { protocol, rootDomain } from '@/lib/utils';

export const maxDuration = 60; // seconds

/**
 * Re-generate worksheets for an existing classroom (klase) viewer.
 * GET ?lang=lv|en|lt&format=pdf|html&mode=autodetect|standard&template=klase|parent
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ viewerId: string }> }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { viewerId } = await params;
    const search = request.nextUrl.searchParams;
    const lang = search.get('lang') ?? 'lv';
    const format = search.get('format') === 'html' ? 'html' : 'pdf';
    // Registrations via /klase always use autodetect mode
    const mode: 'standard' | 'autodetect' = search.get('mode') === 'standard' ? 'standard' : 'autodetect';

    if (!(KLASE_WORKSHEET_LANGS as readonly string[]).includes(lang)) {
      return NextResponse.json({ error: 'Unsupported language' }, { status: 400 });
    }

    const service = createServiceClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const classroomConfig = await getViewerConfig(viewerId, service);
    if (!classroomConfig) return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });
    if (classroomConfig.userId !== user.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    if (!classroomConfig.parentViewerId) {
      return NextResponse.json({ error: 'Not a classroom viewer' }, { status: 400 });
    }
    if (!classroomConfig.shortCode) {
      return NextResponse.json({ error: 'Classroom viewer has no short code' }, { status: 400 });
    }

    const parentConfig = await getViewerConfig(classroomConfig.parentViewerId, service);
    if (!parentConfig) return NextResponse.json({ error: 'Parent viewer not found' }, { status: 404 });

    // A klase gets its own copy of the layout at registration, editable in its Worksheet Builder.
    // Use that copy by default; template=parent renders the museum viewer's current layout instead.
    const worksheetLayout = search.get('template') === 'parent'
      ? undefined
      : classroomConfig.settings?.worksheetLayout;

    // Plain PIN is only available if cached (at registration or after "Generate new PIN")
    let plainPin: string | undefined;
    try {
      plainPin = (await redis.get<string>(`viewer:${viewerId}:plain_pin`)) ?? undefined;
    } catch (err) {
      console.error('[admin/klase/worksheets] failed to read plain PIN:', err);
    }

    const { html } = await buildKlaseWorksheetHtml({
      classroomId: viewerId,
      shortCode: classroomConfig.shortCode,
      classroomName: classroomConfig.name,
      parentViewerId: classroomConfig.parentViewerId,
      parentConfig,
      baseUrl: `${protocol}://${rootDomain}`,
      lang,
      mode,
      plainPin: plainPin ? String(plainPin) : undefined,
      worksheetLayout,
      supabase: service,
    });

    const pinHeader = { 'X-Pin-Included': plainPin ? '1' : '0', 'Cache-Control': 'no-store' };

    if (format === 'html') {
      return new NextResponse(html, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8', ...pinHeader },
      });
    }

    const pdfBuffer = await renderWorksheetPdf(html);
    const safeName = classroomConfig.name.replace(/[^a-zA-Z0-9-_ ]/g, '').trim() || 'worksheets';

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${safeName}-${lang}.pdf"`,
        'Content-Length': String(pdfBuffer.byteLength),
        ...pinHeader,
      },
    });
  } catch (err: any) {
    console.error('[admin/klase/worksheets] error:', err);
    return NextResponse.json({ error: 'Worksheet generation failed', details: err.message }, { status: 500 });
  }
}
