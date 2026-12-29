import { NextRequest, NextResponse } from 'next/server';

import { rejectUnlessStaff } from '@/lib/auth';
import { getViewerConfig, setViewerLogo } from '@/lib/viewers';

export async function POST(request: NextRequest) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const { viewerId } = await request.json();
  if (!(await getViewerConfig(String(viewerId)))) {
    return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });
  }
  await setViewerLogo(viewerId, null);
  return NextResponse.json({ success: true });
}
