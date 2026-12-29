import { NextRequest, NextResponse } from 'next/server';

import { rejectUnlessStaff } from '@/lib/auth';
import { deleteModelTexture, getModelTextures, getViewerModel, moveModelTexture } from '@/lib/viewers';

type Context = { params: Promise<{ modelId: string }> };

/** GET: all drawings of a model, optionally only those uploaded through one viewer (?viewerId=). */
export async function GET(request: NextRequest, { params }: Context) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const { modelId } = await params;
  if (!(await getViewerModel(modelId))) return NextResponse.json({ error: 'Model not found' }, { status: 404 });
  const textures = await getModelTextures(modelId, request.nextUrl.searchParams.get('viewerId'));
  return NextResponse.json({ success: true, textures, count: textures.length });
}

/** DELETE ?textureId=: delete one drawing. */
export async function DELETE(request: NextRequest, { params }: Context) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const { modelId } = await params;
  const textureId = request.nextUrl.searchParams.get('textureId');
  if (!textureId) return NextResponse.json({ error: 'Texture ID is required' }, { status: 400 });
  if (!(await deleteModelTexture(textureId, modelId))) {
    return NextResponse.json({ error: 'Texture not found' }, { status: 404 });
  }
  return NextResponse.json({ success: true, message: 'Texture deleted successfully' });
}

/** PATCH { textureId, targetModelId }: move a drawing to another model of the same viewer. */
export async function PATCH(request: NextRequest, { params }: Context) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const { modelId } = await params;
  const { textureId, targetModelId } = await request.json();
  if (!textureId || !targetModelId) {
    return NextResponse.json({ error: 'Texture ID and target model ID are required' }, { status: 400 });
  }
  if (modelId === targetModelId) return NextResponse.json({ error: 'Choose a different model' }, { status: 400 });

  const [source, target] = await Promise.all([getViewerModel(modelId), getViewerModel(targetModelId)]);
  if (!source || !target) return NextResponse.json({ error: 'Model not found' }, { status: 404 });
  if (source.viewer_id !== target.viewer_id) {
    return NextResponse.json(
      { error: 'Textures can only be moved between models in the same viewer' },
      { status: 403 }
    );
  }
  if (!(await moveModelTexture(textureId, modelId, targetModelId))) {
    return NextResponse.json({ error: 'Texture not found' }, { status: 404 });
  }
  return NextResponse.json({ success: true, message: 'Texture moved successfully' });
}
