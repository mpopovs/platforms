import type { Metadata } from 'next';
import { ViewerPage, viewerMetadata } from '@/app/viewer/viewer-page';
import { getViewerConfigByShortCode } from '@/lib/viewers';

type Props = { params: Promise<{ shortCode: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return viewerMetadata(await getViewerConfigByShortCode((await params).shortCode));
}

/** A display, by its short code: /v/hHk3. */
export default async function Page({ params }: Props) {
  return <ViewerPage config={await getViewerConfigByShortCode((await params).shortCode)} />;
}
