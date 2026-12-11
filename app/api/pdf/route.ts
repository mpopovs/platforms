import { NextRequest, NextResponse } from 'next/server';
import { renderWorksheetPdf } from '@/lib/pdf';

export const maxDuration = 60; // seconds

export async function POST(request: NextRequest) {
  try {
    const { html } = await request.json() as { html: string };
    if (!html || typeof html !== 'string') {
      return NextResponse.json({ error: 'html is required' }, { status: 400 });
    }

    const pdfBuffer = await renderWorksheetPdf(html);

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="worksheets.pdf"',
        'Content-Length': String(pdfBuffer.byteLength),
      },
    });
  } catch (err: any) {
    console.error('[api/pdf] error:', err);
    return NextResponse.json({ error: 'PDF generation failed', details: err.message }, { status: 500 });
  }
}
