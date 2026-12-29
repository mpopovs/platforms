import { redirect } from 'next/navigation';
import { getStaff } from '@/lib/auth';
import { getViewerConfig, getViewerModels } from '@/lib/viewers';
import WorksheetBuilder from './worksheet-builder';

export default async function WorksheetBuilderPage({ params }: { params: Promise<{ viewerId: string }> }) {
  if (!(await getStaff())) redirect('/login');

  const viewer = await getViewerConfig((await params).viewerId);
  if (!viewer) redirect('/admin/viewers');

  return (
    <WorksheetBuilder
      viewer={{ id: viewer.id, name: viewer.name, settings: viewer.settings }}
      // Classes use the models of their museum viewer.
      models={await getViewerModels(viewer.parentViewerId ?? viewer.id)}
    />
  );
}
