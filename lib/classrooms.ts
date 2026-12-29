import { getDb } from './db';

export type ClassroomRegistration = {
  viewer_id: string;
  school_name: string;
  teacher_name: string | null;
  created_at: string;
};

export type SurveyAnswer = { question_id: string; value: string | string[] };

export async function recordClassroomRegistration(registration: {
  viewerId: string;
  parentViewerId: string;
  schoolName: string;
  teacherName: string | null;
  teacherEmail: string | null;
  childCount: number;
}): Promise<void> {
  getDb()
    .prepare(
      `INSERT INTO classroom_registrations
         (viewer_id, parent_viewer_id, school_name, teacher_name, teacher_email, child_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      registration.viewerId,
      registration.parentViewerId,
      registration.schoolName,
      registration.teacherName,
      registration.teacherEmail,
      registration.childCount,
      new Date().toISOString()
    );
}

export async function getClassroomRegistrations(parentViewerId: string): Promise<ClassroomRegistration[]> {
  return getDb()
    .prepare(
      `SELECT viewer_id, school_name, teacher_name, created_at FROM classroom_registrations
       WHERE parent_viewer_id = ? ORDER BY created_at DESC`
    )
    .all(parentViewerId) as ClassroomRegistration[];
}

export async function saveTeacherSurveyResponse(response: {
  viewerId: string;
  pin: string | null;
  lang: string;
  answers: SurveyAnswer[];
}): Promise<void> {
  getDb()
    .prepare('INSERT INTO teacher_survey_responses (viewer_id, pin, lang, answers, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(response.viewerId, response.pin, response.lang, JSON.stringify(response.answers), new Date().toISOString());
}

/** Answers given for a museum viewer directly and by all of its classes, newest first. */
export async function getTeacherSurveyResponses(parentViewerId: string) {
  const rows = getDb()
    .prepare(
      `SELECT r.* FROM teacher_survey_responses r JOIN viewers v ON v.id = r.viewer_id
       WHERE v.id = ? OR v.parent_viewer_id = ? ORDER BY r.created_at DESC`
    )
    .all(parentViewerId, parentViewerId) as Array<{
    id: number;
    viewer_id: string;
    lang: string;
    answers: string;
    created_at: string;
  }>;
  return rows.map((row) => ({ ...row, id: String(row.id), answers: JSON.parse(row.answers) as SurveyAnswer[] }));
}
