import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getStaff } from '@/lib/auth';
import { getBaseUrl } from '@/lib/config';
import { getAllViewerConfigs, getViewerModelsWithTextures, withoutPin } from '@/lib/viewers';
import { ViewersManagement } from './viewers-management';

export const metadata: Metadata = { title: 'Viewers' };

export default async function ViewersPage() {
  if (!(await getStaff())) redirect('/login');

  const viewers = await Promise.all(
    (await getAllViewerConfigs()).map(async (viewer) => ({
      ...withoutPin(viewer),
      models: (await getViewerModelsWithTextures(viewer)).sort((a, b) => a.order_index - b.order_index),
    }))
  );

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <ViewersManagement initialViewers={viewers} baseUrl={getBaseUrl()} />
    </div>
  );
}
