import { NextRequest, NextResponse } from 'next/server';

import { rejectUnlessStaff } from '@/lib/auth';
import { BUCKETS, saveImage } from '@/lib/storage';
import { getViewerConfig, setViewerLogo } from '@/lib/viewers';

/** POST { viewerId, file }: set or replace a viewer's logo. */
export async function POST(request: NextRequest) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const form = await request.formData();
  const viewer = await getViewerConfig(String(form.get('viewerId')));
  if (!viewer) return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });

  const saved = await saveImage(BUCKETS.VIEWER_LOGOS, [viewer.id], form.get('file'));
  if ('error' in saved) return NextResponse.json({ error: saved.error }, { status: 400 });
  await setViewerLogo(viewer.id, saved.url);
  return NextResponse.json({ success: true, logoUrl: saved.url });
}
