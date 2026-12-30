import { notFound, redirect } from 'next/navigation';
import { BASE_PATH } from '@/lib/base-path';
import { getViewerConfigByShortCode } from '@/lib/viewers';

/** GET /c/[shortCode]: the short address printed on a class's worksheets, leading to its upload page. */
export async function GET(_request: Request, { params }: { params: Promise<{ shortCode: string }> }) {
  const viewer = await getViewerConfigByShortCode((await params).shortCode);
  if (!viewer) notFound();
  redirect(`${BASE_PATH}/upload/${viewer.id}`);
}
