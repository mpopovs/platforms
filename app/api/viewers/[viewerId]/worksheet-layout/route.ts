import { NextRequest, NextResponse } from 'next/server';

import { rejectUnlessStaff } from '@/lib/auth';
import type { WorksheetLayout } from '@/lib/types/viewer';
import { getViewerConfig, updateViewer } from '@/lib/viewers';

/** PUT { layout }: save a viewer's worksheet layout, or go back to the standard one with null. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ viewerId: string }> }) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const viewer = await getViewerConfig((await params).viewerId);
  if (!viewer) return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });

  const layout: WorksheetLayout | null = (await request.json()).layout ?? null;
  await updateViewer(viewer.id, { settings: { ...viewer.settings, worksheetLayout: layout ?? undefined } });
  return NextResponse.json({ success: true, layout });
}
