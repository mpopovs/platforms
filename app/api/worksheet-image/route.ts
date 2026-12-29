import { NextRequest, NextResponse } from 'next/server';

import { rejectUnlessStaff } from '@/lib/auth';
import { BUCKETS, saveImage } from '@/lib/storage';
import { getViewerConfig } from '@/lib/viewers';

/** POST { viewerId, file }: store a picture used in the worksheet builder. */
export async function POST(request: NextRequest) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const form = await request.formData();
  const viewer = await getViewerConfig(String(form.get('viewerId')));
  if (!viewer) return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });

  const saved = await saveImage(BUCKETS.TEXTURE_TEMPLATES, ['worksheet-images', viewer.id], form.get('file'));
  if ('error' in saved) return NextResponse.json({ error: saved.error }, { status: 400 });
  return NextResponse.json({ url: saved.url });
}
