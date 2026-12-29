import { notFound, redirect } from 'next/navigation';
import { getViewerModelByShortCode } from '@/lib/viewers';

/** GET /u/[shortCode]: the short address in a model's QR code, leading to its upload page. */
export async function GET(_request: Request, { params }: { params: Promise<{ shortCode: string }> }) {
  const model = await getViewerModelByShortCode((await params).shortCode);
  if (!model) notFound();
  redirect(`/upload/${model.viewer_id}/${model.id}`);
}
