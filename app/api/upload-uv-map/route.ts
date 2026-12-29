import { NextRequest, NextResponse } from 'next/server';

import { rejectUnlessStaff } from '@/lib/auth';
import { BUCKETS, saveImage } from '@/lib/storage';
import { getViewerModel, updateViewerModel } from '@/lib/viewers';

/** POST { modelId, file }: set or replace a model's UV map image. */
export async function POST(request: NextRequest) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const form = await request.formData();
  const model = await getViewerModel(String(form.get('modelId')));
  if (!model) return NextResponse.json({ error: 'Model not found' }, { status: 404 });

  const saved = await saveImage(BUCKETS.TEXTURE_TEMPLATES, [model.viewer_id, model.id], form.get('file'));
  if ('error' in saved) return NextResponse.json({ error: saved.error }, { status: 400 });
  await updateViewerModel(model.id, { uv_map_url: saved.url });
  return NextResponse.json({ success: true, uvMapUrl: saved.url });
}

/** DELETE ?modelId=: remove a model's UV map. */
export async function DELETE(request: NextRequest) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const model = await getViewerModel(request.nextUrl.searchParams.get('modelId') ?? '');
  if (!model) return NextResponse.json({ error: 'Model not found' }, { status: 404 });
  await updateViewerModel(model.id, { uv_map_url: null });
  return NextResponse.json({ success: true });
}
