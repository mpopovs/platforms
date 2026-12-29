import { NextRequest, NextResponse } from 'next/server';

import { rejectUnlessStaff } from '@/lib/auth';
import { generateQRCodeImage, generateTextureTemplate, generateWorksheetFromLayout } from '@/lib/qr-codes';
import { getMarkerIdBase, getViewerConfig, getViewerModel } from '@/lib/viewers';

/** GET: a model's printable worksheet as an HTML page. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ modelId: string }> }) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const model = await getViewerModel((await params).modelId);
  const viewer = model && (await getViewerConfig(model.viewer_id));
  if (!model || !viewer) return NextResponse.json({ error: 'Model not found' }, { status: 404 });

  const uploadUrl = model.qr_code_data!;
  const qrCode = await generateQRCodeImage(uploadUrl, { width: 512, margin: 2 });
  const uvMap = model.uv_map_url ?? null;
  const layout = viewer.settings.worksheetLayout;
  const html = layout
    ? generateWorksheetFromLayout(
        layout,
        qrCode,
        uvMap,
        model.name,
        viewer.name,
        uploadUrl,
        getMarkerIdBase(model),
        undefined, // language: use the layout's own
        model.id
      )
    : generateTextureTemplate(qrCode, model.name, viewer.name, uvMap, uploadUrl, getMarkerIdBase(model));

  return new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Disposition': `inline; filename="texture-template-${model.name.replace(/[^a-z0-9]/gi, '-')}.html"`,
    },
  });
}
