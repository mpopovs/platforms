import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getStaff } from '@/lib/auth';
import { getViewerConfig } from '@/lib/viewers';
import { TeacherSurveyResultsViewer } from './results-viewer';

export const metadata: Metadata = { title: 'Teacher survey results' };

export default async function TeacherSurveyPage({ searchParams }: { searchParams: Promise<{ viewerId?: string }> }) {
  if (!(await getStaff())) redirect('/login');

  const viewer = await getViewerConfig((await searchParams).viewerId ?? '');
  if (!viewer) redirect('/admin/viewers');

  return (
    <div className="container mx-auto p-6 space-y-4">
      <Link
        href={`/admin/viewers/${viewer.id}`}
        className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4 mr-1" />
        {viewer.name}
      </Link>
      <h1 className="text-xl font-bold">Teacher survey results</h1>
      <TeacherSurveyResultsViewer viewerId={viewer.id} />
    </div>
  );
}
