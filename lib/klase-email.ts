import nodemailer from 'nodemailer';

export function isEmailConfigured(): boolean {
  return !!process.env.SMTP_HOST;
}

/** Send a teacher the class link, PIN and worksheets. */
export async function sendWorksheetEmail(options: {
  to: string;
  classroomName: string;
  viewerLink: string;
  plainPin: string;
  pdf: Buffer;
  lang: string;
}): Promise<void> {
  const { to, classroomName, viewerLink, plainPin, pdf, lang } = options;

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

  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });

  await transporter.sendMail({
    from: { name: 'Claypixels', address: process.env.SMTP_FROM || process.env.SMTP_USER || '' },
    to: { name: '', address: to },
    subject: subjects[lang] ?? subjects.en,
    text: bodies[lang] ?? bodies.en,
    attachments: [{ filename: 'worksheets.pdf', content: pdf, contentType: 'application/pdf' }],
  });
}
