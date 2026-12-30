import { notFound, redirect } from 'next/navigation';
import { BASE_PATH } from '@/lib/base-path';
import { getViewerModelByShortCode } from '@/lib/viewers';

/** GET /u/[shortCode]: the short address in a model's QR code, leading to its upload page. */
export async function GET(_request: Request, { params }: { params: Promise<{ shortCode: string }> }) {
  const model = await getViewerModelByShortCode((await params).shortCode);
  if (!model) notFound();
  redirect(`${BASE_PATH}/upload/${model.viewer_id}/${model.id}`);
}
