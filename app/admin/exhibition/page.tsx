import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getStaff } from '@/lib/auth';
import { getBaseUrl } from '@/lib/config';
import { listExhibitionConfigs } from '@/lib/exhibition';
import { getAllViewerConfigs, getViewerModels } from '@/lib/viewers';
import { ExhibitionCuration } from './exhibition-curation';

export const metadata: Metadata = {
  title: 'Exhibition Grid',
  description: 'Curate the multi-model exhibition show display',
};

export default async function ExhibitionAdminPage() {
  if (!(await getStaff())) redirect('/login');

  // Classroom ("klase") viewers inherit their models from their parent viewer,
  // so the model browser only needs to list top-level viewers.
  const topLevelViewers = (await getAllViewerConfigs()).filter((viewer) => !viewer.parentViewerId);
  const viewersWithModels = await Promise.all(
    topLevelViewers.map(async ({ id, name }) => ({ id, name, models: await getViewerModels(id) }))
  );

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <ExhibitionCuration
        viewers={viewersWithModels}
        initialConfigs={await listExhibitionConfigs()}
        baseUrl={getBaseUrl()}
      />
    </div>
  );
}
