import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import type { ViewerConfig } from '@/lib/types/viewer';
import { hasViewerSession, VIEWER_COOKIE, withoutPin } from '@/lib/viewers';
import { ViewerDisplay } from './[viewerId]/viewer-display';

/** What /viewer/[id], /v/[code] and /[code] all show: the display, or its PIN form until the PIN is entered. */
export async function ViewerPage({ config }: { config: ViewerConfig | null }) {
  if (!config) notFound();
  const isAuthenticated = await hasViewerSession((await cookies()).get(VIEWER_COOKIE)?.value, config.id);
  return <ViewerDisplay viewerId={config.id} config={withoutPin(config)} isAuthenticated={isAuthenticated} />;
}

export function viewerMetadata(config: ViewerConfig | null): Metadata {
  if (!config) return { title: 'Viewer Not Found' };
  return {
    title: config.settings.displayTitle || config.name,
    description: config.settings.displayMessage || 'Secure viewer display',
  };
}
