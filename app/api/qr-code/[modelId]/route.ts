import { NextRequest, NextResponse } from 'next/server';

import { rejectUnlessStaff } from '@/lib/auth';
import { generateQRCodeBuffer } from '@/lib/qr-codes';
import { getViewerModel } from '@/lib/viewers';

/** GET: a model's upload QR code as a printable PNG. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ modelId: string }> }) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const model = await getViewerModel((await params).modelId);
  if (!model) return NextResponse.json({ error: 'Model not found' }, { status: 404 });

  const png = await generateQRCodeBuffer(model.qr_code_data!, { width: 1024, margin: 2 });
  return new NextResponse(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': `attachment; filename="qr-code-${model.name.replace(/[^a-z0-9]/gi, '-')}.png"`,
      'Cache-Control': 'no-store',
    },
  });
}
