import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import { generateViewerId, generatePin } from '@/lib/types/viewer';
import { saveViewerConfig, getViewerConfig } from '@/lib/viewers';
import { generateShortCode } from '@/lib/short-links';
import { buildKlaseWorksheetHtml } from '@/lib/klase-worksheets';
import { redis } from '@/lib/redis';
import { protocol, rootDomain } from '@/lib/utils';

async function sendWorksheetEmail(options: {
  to: string;
  classroomName: string;
  viewerLink: string;
  plainPin: string;
  worksheetHtml: string;
  baseUrl: string;
  lang: string;
}) {
  const { to, classroomName, viewerLink, plainPin, worksheetHtml, baseUrl, lang } = options;

  // Generate PDF via internal API call
  const pdfRes = await fetch(`${baseUrl}/api/pdf`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ html: worksheetHtml }),
  });
  if (!pdfRes.ok) {
    throw new Error(`PDF generation failed with status ${pdfRes.status}`);
  }
  const pdfBuffer = Buffer.from(await pdfRes.arrayBuffer());

  const subjects: Record<string, string> = {
    lv: `Klases reģistrācija – ${classroomName}`,
    ru: `Регистрация класса – ${classroomName}`,
    en: `Class registration – ${classroomName}`,
  };
  const bodies: Record<string, string> = {
    lv: `Labdien!\n\nJūsu klase ir veiksmīgi reģistrēta.\n\nKlases nosaukums: ${classroomName}\nSaite uz skatītāju: ${viewerLink}\nPIN kods: ${plainPin}\n\nPielikumā atradīsiet darba lapas PDF failu.\n\nClaypixels`,
    ru: `Здравствуйте!\n\nВаш класс успешно зарегистрирован.\n\nНазвание класса: ${classroomName}\nСсылка на просмотрщик: ${viewerLink}\nPIN-код: ${plainPin}\n\nРабочие листы PDF прилагаются.\n\nClaypixels`,
    en: `Hello!\n\nYour classroom has been successfully registered.\n\nClass name: ${classroomName}\nViewer link: ${viewerLink}\nPIN code: ${plainPin}\n\nThe worksheets PDF is attached.\n\nClaypixels`,
  };

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  await transporter.sendMail({
    from: `Claypixels <${process.env.SMTP_FROM ?? process.env.SMTP_USER}>`,
    to,
    subject: subjects[lang] ?? subjects.en,
    text: bodies[lang] ?? bodies.en,
    attachments: [
      {
        filename: 'worksheets.pdf',
        content: pdfBuffer,
        contentType: 'application/pdf',
      },
    ],
  });
}

/** Service role client — bypasses RLS for public classroom registration */
function serviceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { school_name, teacher_name, teacher_email, child_count, parent_viewer_id, mode, lang } = body;
    const uploadMode: 'standard' | 'autodetect' = mode === 'standard' ? 'standard' : 'autodetect';
    const worksheetLang: string = lang || 'en';

    if (!school_name?.trim() || !parent_viewer_id) {
      return NextResponse.json(
        { error: 'School name and museum viewer are required' },
        { status: 400 }
      );
    }

    const supabase = serviceClient();

    // Validate parent viewer exists, is not itself a child, and has classrooms enabled
    const parentConfig = await getViewerConfig(parent_viewer_id, supabase);
    if (!parentConfig) {
      return NextResponse.json({ error: 'Museum viewer not found' }, { status: 404 });
    }
    if (parentConfig.parentViewerId) {
      return NextResponse.json({ error: 'Cannot nest classroom viewers' }, { status: 400 });
    }
    if (!parentConfig.settings?.classroomEnabled) {
      return NextResponse.json({ error: 'Classroom viewers are not enabled for this display' }, { status: 403 });
    }

    // Generate classroom viewer credentials
    const classroomId = generateViewerId();
    const plainPin = generatePin();
    const hashedPin = await bcrypt.hash(plainPin, 10);
    const shortCode = generateShortCode();
    const classroomName = `${school_name.trim()} – Klase`;

    // Create classroom viewer (inherits parent settings, adds parent_viewer_id)
    await saveViewerConfig(
      {
        id: classroomId,
        userId: parentConfig.userId,
        name: classroomName,
        pin: hashedPin,
        shortCode,
        logo_url: parentConfig.logo_url ?? null,
        parentViewerId: parent_viewer_id,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        settings: {
          ...parentConfig.settings,
          displayTitle: classroomName,
          displayMessage: '',
        },
      },
      supabase
    );

    // Record the registration
    await supabase.from('classroom_registrations').insert({
      school_name: school_name.trim(),
      teacher_name: teacher_name?.trim() || null,
      teacher_email: teacher_email?.trim() || null,
      child_count: Math.max(1, parseInt(child_count) || 1),
      viewer_id: classroomId,
      parent_viewer_id,
    });

    // Keep the plain PIN retrievable by the admin (same key as generateNewPinAction),
    // so worksheets can be re-downloaded later with the PIN on the instruction page
    try {
      await redis.set(`viewer:${classroomId}:plain_pin`, plainPin, { ex: 60 * 60 * 24 * 30 });
    } catch (err) {
      console.error('[klase/register] failed to cache plain PIN:', err);
    }

    const baseUrl = `${protocol}://${rootDomain}`;
    const viewerLink = `${baseUrl}/v/${shortCode}`;
    const { html: worksheetHtml, modelCount } = await buildKlaseWorksheetHtml({
      classroomId,
      shortCode,
      classroomName,
      parentViewerId: parent_viewer_id,
      parentConfig,
      baseUrl,
      lang: worksheetLang,
      mode: uploadMode,
      plainPin,
      supabase,
    });

    // Fire-and-forget: send PDF to teacher's email (does not block the response)
    if (teacher_email?.trim()) {
      sendWorksheetEmail({
        to: teacher_email.trim(),
        classroomName,
        viewerLink,
        plainPin,
        worksheetHtml,
        baseUrl,
        lang: worksheetLang,
      }).catch((err: unknown) => {
        console.error('[klase/register] email send failed:', err);
      });
    }

    return NextResponse.json({
      success: true,
      viewerLink,
      pin: plainPin,
      shortCode,
      classroomName,
      modelCount,
      worksheetHtml,
      mode: uploadMode,
    });
  } catch (error: any) {
    console.error('[klase/register] error:', error);
    return NextResponse.json(
      { error: 'Registration failed', details: error.message },
      { status: 500 }
    );
  }
}
