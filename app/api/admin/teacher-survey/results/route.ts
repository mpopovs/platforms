import { NextRequest, NextResponse } from 'next/server';

import { rejectUnlessStaff } from '@/lib/auth';
import { getClassroomRegistrations, getTeacherSurveyResponses } from '@/lib/classrooms';
import { getViewerConfig } from '@/lib/viewers';

/** GET ?viewerId=: teacher survey answers for a museum viewer and all its classes, counted per question. */
export async function GET(request: NextRequest) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const viewer = await getViewerConfig(request.nextUrl.searchParams.get('viewerId') ?? '');
  if (!viewer) return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });

  const survey = viewer.settings.worksheetLayout?.klaseInstructionPage?.teacherSurvey;
  if (!survey?.enabled || !survey.questions?.length)
    return NextResponse.json({ questions: [], totalResponses: 0, classrooms: [] });

  const registrations = await getClassroomRegistrations(viewer.id);
  const responses = await getTeacherSurveyResponses(viewer.id);
  const schoolMap = Object.fromEntries(registrations.map((r) => [r.viewer_id, r.school_name]));

  const questionStats = survey.questions.map((q: any) => {
    const allAnswers: Array<{ responseId: string; value: string | string[]; school: string; lang: string; date: string }> = [];
    const optionCounts: Record<string, number> = {};

    for (const resp of responses) {
      const ans = resp.answers.find(a => a.question_id === q.id);
      if (!ans) continue;

      allAnswers.push({
        responseId: resp.id,
        value: ans.value,
        school: schoolMap[resp.viewer_id] ?? resp.viewer_id,
        lang: resp.lang,
        date: resp.created_at,
      });

      if (q.type === 'checkbox') {
        const vals = Array.isArray(ans.value) ? ans.value : [ans.value];
        for (const v of vals) {
          optionCounts[v] = (optionCounts[v] ?? 0) + 1;
        }
      } else if (q.type === 'likert') {
        const v = String(ans.value);
        optionCounts[v] = (optionCounts[v] ?? 0) + 1;
      }
    }

    return {
      id: q.id,
      type: q.type,
      text: q.text,
      options: q.options,
      totalAnswered: allAnswers.length,
      optionCounts,
      textAnswers: q.type !== 'checkbox' && q.type !== 'likert' ? allAnswers : [],
    };
  });

  return NextResponse.json({
    questions: questionStats,
    totalResponses: responses.length,
    classrooms: registrations.map((r) => ({
      viewerId: r.viewer_id,
      schoolName: r.school_name,
      teacherName: r.teacher_name,
      createdAt: r.created_at,
    })),
  });
}
