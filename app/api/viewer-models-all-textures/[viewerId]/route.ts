import { NextRequest, NextResponse } from 'next/server';

import { getViewerConfig, getViewerModelsWithAllTextures, mayLoadDrawings, VIEWER_COOKIE } from '@/lib/viewers';

/** GET: every model of a viewer with all its drawings (used when the display cycles through drawings). Classes need their PIN. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ viewerId: string }> }) {
  const config = await getViewerConfig((await params).viewerId);
  if (!config) return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });
  if (!(await mayLoadDrawings(config, request.cookies.get(VIEWER_COOKIE)?.value))) {
    return NextResponse.json({ error: 'PIN required' }, { status: 401 });
  }

  const models = await getViewerModelsWithAllTextures(config);
  return NextResponse.json({
    success: true,
    models,
    count: models.length,
    totalTextures: models.reduce((sum, model) => sum + model.textures.length, 0),
  });
}
