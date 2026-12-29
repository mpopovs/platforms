import { notFound } from 'next/navigation';
import { getViewerConfig, getViewerModel } from '@/lib/viewers';
import { UploadPageContent } from './upload-page-content';

/** Upload page for one model, reached from the QR code on its worksheet. */
export default async function UploadTexturePage({
  params,
}: {
  params: Promise<{ viewerId: string; modelId: string }>;
}) {
  const { viewerId, modelId } = await params;
  const viewer = await getViewerConfig(viewerId);
  const model = await getViewerModel(modelId);
  // Classes use the models of their museum viewer.
  if (!viewer || !model || model.viewer_id !== (viewer.parentViewerId ?? viewer.id)) notFound();

  return (
    <div className="min-h-screen">
      <UploadPageContent
        viewerId={viewerId}
        modelId={modelId}
        modelUrl={model.model_file_url}
        modelName={model.name}
        viewerName={viewer.name}
        viewerLogoUrl={viewer.logo_url}
        certificateBottomImageUrl={viewer.settings.certificateBottomImageUrl}
      />
    </div>
  );
}
