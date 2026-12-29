import { NextRequest, NextResponse } from 'next/server';

import { saveTeacherSurveyResponse, type SurveyAnswer } from '@/lib/classrooms';
import { getViewerConfig, getViewerConfigByShortCode } from '@/lib/viewers';

type Context = { params: Promise<{ viewerId: string }> };
const MAX_ANSWER_LENGTH = 5000;

/** The viewer (by id or short code) and its teacher survey, if there is one to answer. */
async function findSurvey({ params }: Context) {
  const { viewerId } = await params;
  const config = (await getViewerConfig(viewerId)) ?? (await getViewerConfigByShortCode(viewerId));
  const survey = config?.settings.worksheetLayout?.klaseInstructionPage?.teacherSurvey;
  return config && survey?.enabled ? { viewerId: config.id, survey } : null;
}

/** GET: the survey questions. */
export async function GET(_request: NextRequest, context: Context) {
  const found = await findSurvey(context);
  return found
    ? NextResponse.json({ survey: found.survey, viewerId: found.viewerId })
    : NextResponse.json({ error: 'Survey not found' }, { status: 404 });
}

/** POST { answers, pin, lang }: a teacher's answers. Public, so only answers to real questions are kept. */
export async function POST(request: NextRequest, context: Context) {
  const { answers, pin, lang } = await request.json();
  if (!Array.isArray(answers)) return NextResponse.json({ error: 'answers array required' }, { status: 400 });

  const found = await findSurvey(context);
  if (!found) return NextResponse.json({ error: 'Survey not found' }, { status: 404 });

  const text = (value: unknown) => String(value ?? '').slice(0, MAX_ANSWER_LENGTH);
  const accepted = (found.survey.questions ?? []).flatMap((question): SurveyAnswer[] => {
    const answer = answers.find((a) => a?.question_id === question.id);
    if (!answer) return [];
    const value = Array.isArray(answer.value) ? answer.value.slice(0, 50).map(text) : text(answer.value);
    return [{ question_id: question.id, value }];
  });

  await saveTeacherSurveyResponse({
    viewerId: found.viewerId,
    pin: pin ? text(pin).slice(0, 20) : null,
    lang: text(lang || 'en').slice(0, 5),
    answers: accepted,
  });
  return NextResponse.json({ ok: true });
}
