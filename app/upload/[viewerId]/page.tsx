import { notFound } from 'next/navigation';
import { getMarkerIdBase, getViewerConfig, getViewerModels } from '@/lib/viewers';
import { AutoUploadForm } from './auto-upload-form';

/** Upload page for a whole viewer: the worksheet's corner markers tell which model a photo belongs to. */
export default async function ViewerUploadPage({ params }: { params: Promise<{ viewerId: string }> }) {
  const viewer = await getViewerConfig((await params).viewerId);
  if (!viewer) notFound();

  // Classes use the models of their museum viewer.
  const models = await getViewerModels(viewer.parentViewerId ?? viewer.id);
  if (models.length === 0) notFound();

  return (
    <div className="min-h-screen">
      <AutoUploadForm
        viewerId={viewer.id}
        viewerName={viewer.name}
        viewerLogoUrl={viewer.logo_url}
        models={models.map((model) => ({
          id: model.id,
          name: model.name,
          model_file_url: model.model_file_url,
          marker_id_base: getMarkerIdBase(model),
        }))}
        certificateBottomImageUrl={viewer.settings.certificateBottomImageUrl}
      />
    </div>
  );
}
