import type { Metadata } from 'next';
import { getAllViewerConfigs } from '@/lib/viewers';
import { KlaseFlow } from './klase-flow';

export const metadata: Metadata = {
  title: 'Klases reģistrācija | Claypixel',
  description: 'Reģistrējiet savu klasi un iegūstiet darba lapas 3D modelēšanas nodarbībai.',
};

export const dynamic = 'force-dynamic';

export default async function KlasePage() {
  // Only the displays where staff have turned classroom registration on.
  const parentViewers = (await getAllViewerConfigs())
    .filter((viewer) => !viewer.parentViewerId && viewer.settings.classroomEnabled)
    .map(({ id, name }) => ({ id, name }));

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Klases reģistrācija</h1>
          <p className="text-gray-600">
            Reģistrējiet savu klasi, lai iegūtu darba lapas.
          </p>
        </div>
        <KlaseFlow parentViewers={parentViewers} />
      </div>
    </div>
  );
}
