import { NextRequest, NextResponse } from 'next/server';
import { rejectUnlessStaff } from '@/lib/auth';
import { getViewerConfig } from '@/lib/viewers';

/** GET: one viewer, for the staff page that manages it. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ viewerId: string }> }) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const viewer = await getViewerConfig((await params).viewerId);
  if (!viewer) return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });
  return NextResponse.json({
    id: viewer.id,
    name: viewer.name,
    short_code: viewer.shortCode ?? null,
    logo_url: viewer.logo_url,
    parent_viewer_id: viewer.parentViewerId,
    settings: viewer.settings,
    created_at: new Date(viewer.createdAt).toISOString(),
  });
}
