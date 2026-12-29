import type { Metadata } from 'next';
import { ViewerPage, viewerMetadata } from '@/app/viewer/viewer-page';
import { getViewerConfigByShortCode } from '@/lib/viewers';

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return viewerMetadata(await getViewerConfigByShortCode((await params).code));
}

/** A display, by its short code alone: /hHk3. */
export default async function Page({ params }: Props) {
  return <ViewerPage config={await getViewerConfigByShortCode((await params).code)} />;
}
