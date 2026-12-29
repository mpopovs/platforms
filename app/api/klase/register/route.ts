import bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { recordClassroomRegistration } from '@/lib/classrooms';
import { getBaseUrl } from '@/lib/config';
import { isEmailConfigured, sendWorksheetEmail } from '@/lib/klase-email';
import { buildClassWorksheetPdf, isKlaseWorksheetLang } from '@/lib/klase-worksheets';
import { createShortViewerUrl } from '@/lib/short-links';
import { generateViewerId } from '@/lib/types/viewer';
import {
  createViewer,
  generatePin,
  getViewerConfig,
  getViewerModels,
  newShortCode,
  rememberPlainPin,
} from '@/lib/viewers';

const text = (value: unknown, maxLength: number) => String(value ?? '').trim().slice(0, maxLength);

/** POST: a teacher registers a class and gets a display of its own with a PIN, and worksheets. */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const schoolName = text(body.school_name, 200);
    const teacherEmail = text(body.teacher_email, 254);
    const mode = body.mode === 'standard' ? 'standard' : 'autodetect';
    const lang = isKlaseWorksheetLang(body.lang) ? body.lang : 'en';

    if (!schoolName || !body.parent_viewer_id) {
      return NextResponse.json({ error: 'School name and museum viewer are required' }, { status: 400 });
    }
    if (teacherEmail && !/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(teacherEmail)) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
    }

    const parent = await getViewerConfig(String(body.parent_viewer_id));
    if (!parent) return NextResponse.json({ error: 'Museum viewer not found' }, { status: 404 });
    if (parent.parentViewerId) {
      return NextResponse.json({ error: 'Cannot nest classroom viewers' }, { status: 400 });
    }
    if (!parent.settings.classroomEnabled) {
      return NextResponse.json({ error: 'Classroom viewers are not enabled for this display' }, { status: 403 });
    }

    const classroomId = generateViewerId();
    const plainPin = generatePin();
    const shortCode = await newShortCode();
    const classroomName = `${schoolName} – Klase`;

    // The class starts with a copy of the museum viewer's settings, including its worksheet layout.
    await createViewer({
      id: classroomId,
      name: classroomName,
      pinHash: await bcrypt.hash(plainPin, 10),
      shortCode,
      logoUrl: parent.logo_url,
      parentViewerId: parent.id,
      settings: { ...parent.settings, displayTitle: classroomName, displayMessage: '' },
    });
    await recordClassroomRegistration({
      viewerId: classroomId,
      parentViewerId: parent.id,
      schoolName,
      teacherName: text(body.teacher_name, 200) || null,
      teacherEmail: teacherEmail || null,
      childCount: Math.max(1, parseInt(body.child_count) || 1),
    });
    // Lets staff look the PIN up and print it on worksheets later.
    await rememberPlainPin(classroomId, plainPin);

    const viewerLink = createShortViewerUrl(getBaseUrl(), shortCode);
    const sendEmail = !!teacherEmail && isEmailConfigured();
    if (sendEmail) {
      // Making the PDF takes a few seconds, so the teacher doesn't wait for the email.
      const classroom = (await getViewerConfig(classroomId))!;
      buildClassWorksheetPdf(classroom, lang, mode, plainPin)
        .then((pdf) => sendWorksheetEmail({ to: teacherEmail, classroomName, viewerLink, plainPin, pdf, lang }))
        .catch((error) => console.error('[klase/register] email send failed:', error));
    }

    return NextResponse.json({
      success: true,
      viewerLink,
      pin: plainPin,
      shortCode,
      classroomName,
      modelCount: (await getViewerModels(parent.id)).length,
      mode,
      emailSent: sendEmail,
    });
  } catch (error) {
    console.error('[klase/register] error:', error);
    return NextResponse.json({ error: 'Registration failed' }, { status: 500 });
  }
}
