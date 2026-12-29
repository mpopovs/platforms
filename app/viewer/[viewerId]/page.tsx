import type { Metadata } from 'next';
import { getViewerConfig } from '@/lib/viewers';
import { ViewerPage, viewerMetadata } from '../viewer-page';

type Props = { params: Promise<{ viewerId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return viewerMetadata(await getViewerConfig((await params).viewerId));
}

/** A display, by its full id. */
export default async function Page({ params }: Props) {
  return <ViewerPage config={await getViewerConfig((await params).viewerId)} />;
}
