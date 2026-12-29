import { getBaseUrl } from '@/lib/config';
import { renderWorksheetPdf } from '@/lib/pdf';
import { getMarkerIdBase, getViewerConfig, getViewerModels } from '@/lib/viewers';
import { generateQRCodeImage, generateWorksheetPageContent, generateWorksheetFromLayout, generateKlaseInstructionPageContent, wrapWorksheetPages } from '@/lib/qr-codes';
import type { ViewerConfig, WorksheetLayout } from '@/lib/types/viewer';

/** Languages offered for classroom worksheets (matches the /klase registration form) */
export const KLASE_WORKSHEET_LANGS = ['lv', 'en', 'lt'] as const;

/**
 * Build the printable worksheet HTML for a classroom (klase) viewer.
 * Used both at registration time and when an admin re-downloads worksheets later.
 */
export async function buildKlaseWorksheetHtml(options: {
  classroomId: string;
  shortCode: string;
  classroomName: string;
  parentViewerId: string;
  parentConfig: ViewerConfig;
  baseUrl: string;
  lang: string;
  mode: 'standard' | 'autodetect';
  /** Plain PIN for the instruction page; omitted → placeholder is printed */
  plainPin?: string;
  /** Layout to render instead of the parent viewer's (e.g. the klase's own edited copy) */
  worksheetLayout?: WorksheetLayout;
}): Promise<{ html: string; modelCount: number }> {
  const { classroomId, shortCode, classroomName, parentViewerId, parentConfig, baseUrl, lang, mode, plainPin } = options;
  const customLayout = options.worksheetLayout ?? parentConfig.settings?.worksheetLayout;

  // Fetch parent viewer's models to generate worksheets
  const models = await getViewerModels(parentViewerId);

  const viewerLink = `${baseUrl}/v/${shortCode}`;
  // Short display URL shown as text next to QR — human-typeable, redirects to /upload/[classroomId]
  const displayUrl = `${baseUrl}/c/${shortCode}`;
  const pageContents: string[] = [];

  // Generate one worksheet page per model
  for (const model of models) {
    let uploadUrl: string;
    let markerIdBase: number;

    if (mode === 'autodetect') {
      // All worksheets share one viewer-level URL; ArUco markers identify the model
      uploadUrl = `${baseUrl}/upload/${classroomId}`;
      markerIdBase = getMarkerIdBase(model);
    } else {
      // Standard mode: each worksheet has its own QR code pointing to that model
      uploadUrl = `${baseUrl}/upload/${classroomId}/${model.id}`;
      // All worksheets use markers 0-3 (QR code already identifies the model)
      markerIdBase = 0;
    }

    const qrDataUrl = await generateQRCodeImage(uploadUrl);

    if (customLayout) {
      // Use the worksheet builder's saved layout (innerOnly=true so it embeds into wrapWorksheetPages)
      pageContents.push(
        generateWorksheetFromLayout(
          customLayout,
          qrDataUrl,
          model.uv_map_url ?? null,
          model.name,
          classroomName,
          uploadUrl,
          markerIdBase,
          lang,
          model.id,
          true, // innerOnly — return bare ws-page div
          displayUrl,
        )
      );
    } else {
      pageContents.push(
        generateWorksheetPageContent(
          qrDataUrl,
          model.name,
          classroomName,
          model.uv_map_url ?? null,
          uploadUrl,
          markerIdBase,
          lang,
          displayUrl,
        )
      );
    }
  }

  // Optionally prepend an instruction page if configured in the viewer's worksheet layout
  const instrConfig = customLayout?.klaseInstructionPage;
  if (instrConfig?.enabled) {
    const klaseUrl = `${baseUrl}/klase`;
    const customText = instrConfig.customText?.[lang] ?? instrConfig.customText?.['lv'] ?? instrConfig.customText?.['en'];
    const instrPageContent = await generateKlaseInstructionPageContent(
      klaseUrl,
      plainPin,
      instrConfig.observerSurveyUrl || undefined,
      lang,
      customText,
      instrConfig.translations,
      {
        orientation:       instrConfig.orientation,
        viewerUrl:         viewerLink,
        showHeader:        instrConfig.showHeader  ?? true,
        showKlase:         instrConfig.showKlase   ?? true,
        showPin:           instrConfig.showPin     ?? true,
        showObserver:      instrConfig.showObserver ?? true,
        showKlaseUrlInPin: instrConfig.showKlaseUrlInPin ?? true,
        klaseUrlQrSizeMm:  instrConfig.klaseUrlQrSizeMm,
        klaseUrlTextSizePt: instrConfig.klaseUrlTextSizePt,
        sectionOrder:      instrConfig.sectionOrder,
        bodyItemOrder:     instrConfig.bodyItemOrder,
        bodyRows:          instrConfig.bodyRows as Array<{id:string;items:string[]}> | undefined,
        sectionStyles:     instrConfig.sectionStyles,
        extraBlocks:       instrConfig.extraBlocks,
        teacherSurvey:     instrConfig.teacherSurvey as { enabled?: boolean; title?: Record<string,string>; questions?: Array<{id:string;type:'open'|'checkbox'|'textarea'|'likert';text:Record<string,string>;options?: Array<Record<string,string>>}> } | undefined,
        teacherSurveyUrl:  instrConfig.teacherSurvey?.enabled ? `${baseUrl}/ts/${shortCode}?lang=${lang}` : undefined,
      },
    );
    pageContents.unshift(instrPageContent);
  }

  return { html: wrapWorksheetPages(pageContents), modelCount: models.length };
}

/** A class's worksheets as a PDF, using the class's own copy of the layout. */
export async function buildClassWorksheetPdf(
  classroom: ViewerConfig,
  lang: string,
  mode: 'standard' | 'autodetect',
  plainPin: string | undefined
): Promise<Buffer> {
  const parentConfig = classroom.parentViewerId && (await getViewerConfig(classroom.parentViewerId));
  if (!parentConfig || !classroom.shortCode) throw new Error('Not a class');
  const { html } = await buildKlaseWorksheetHtml({
    classroomId: classroom.id,
    shortCode: classroom.shortCode,
    classroomName: classroom.name,
    parentViewerId: parentConfig.id,
    parentConfig,
    baseUrl: getBaseUrl(),
    lang,
    mode,
    plainPin,
    worksheetLayout: classroom.settings.worksheetLayout,
  });
  return renderWorksheetPdf(html);
}

export function isKlaseWorksheetLang(lang: unknown): lang is (typeof KLASE_WORKSHEET_LANGS)[number] {
  return (KLASE_WORKSHEET_LANGS as readonly unknown[]).includes(lang);
}
