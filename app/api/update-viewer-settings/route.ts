import { NextRequest, NextResponse } from 'next/server';

import { rejectUnlessStaff } from '@/lib/auth';
import type { ViewerSettings } from '@/lib/types/viewer';
import { getViewerConfig, updateViewer } from '@/lib/viewers';

/** The settings this route may change. Anything else in the request is ignored. */
const EDITABLE = [
  'textureCycling',
  'rotationSpeed',
  'backgroundColor',
  'showModelName',
  'showLogoInViewer',
  'ambientLightIntensity',
  'directionalLightIntensity',
  'defaultModelId',
  'certificateBottomImageUrl',
  'classroomEnabled',
] as const satisfies readonly (keyof ViewerSettings)[];

/** POST { viewerId, ...settings }: change a viewer's settings; those left out stay as they are. */
export async function POST(request: NextRequest) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const body = await request.json();
  const viewer = await getViewerConfig(String(body.viewerId));
  if (!viewer) return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });

  const changes = Object.fromEntries(EDITABLE.filter((key) => body[key] != null).map((key) => [key, body[key]]));
  await updateViewer(viewer.id, { settings: { ...viewer.settings, ...changes } });
  return NextResponse.json({ success: true, message: 'Settings updated successfully' });
}
