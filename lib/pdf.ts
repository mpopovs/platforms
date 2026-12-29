import fs from 'node:fs/promises';
import path from 'node:path';
import { FILES_PATH } from './file-urls';
import { resolveFileUrl } from './storage';

/** Server-only helpers for rendering worksheet HTML to an A4 PDF with Puppeteer. */

const IMAGE_TYPES: Record<string, string> = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

/** Put stored images straight into the HTML, so the PDF browser needs no network at all. */
async function inlineStoredImages(html: string): Promise<string> {
  const urls = new Set(html.match(new RegExp(`${FILES_PATH}[\\w./-]+`, 'g')));
  for (const url of urls) {
    const stored = resolveFileUrl(url);
    const type = stored && IMAGE_TYPES[path.extname(stored.file).toLowerCase()];
    if (!type) continue;
    try {
      const data = await fs.readFile(stored.file, 'base64');
      html = html.replaceAll(url, `data:${type};base64,${data}`);
    } catch (error) {
      console.error('Worksheet image is missing:', url, error);
    }
  }
  return html;
}

// One PDF at a time: each needs its own Chromium, and a small server can't run many at once.
let previous: Promise<unknown> = Promise.resolve();

/** Render worksheet HTML to a PDF buffer (portrait A4, zero margins). */
export function renderWorksheetPdf(html: string): Promise<Buffer> {
  const pdf = previous.then(() => render(html));
  previous = pdf.catch(() => {});
  return pdf;
}

async function render(html: string): Promise<Buffer> {
  const inlinedHtml = await inlineStoredImages(html);

  // Loaded only when needed, because it is large.
  const puppeteer = await import('puppeteer');
  const browser = await puppeteer.default.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });

  try {
    const page = await browser.newPage();
    // The page contains names typed in by visitors, so it may neither run scripts nor open addresses.
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      if (/^(data|about):/.test(request.url())) request.continue();
      else request.abort();
    });

    // Set viewport to portrait A4 so paired worksheet panels compute at their print size
    // before the PDF is rendered (210mm × 297mm at 96dpi ≈ 794×1123px).
    await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 1 });
    await page.setContent(inlinedHtml, { waitUntil: 'load', timeout: 30000 });

    // Generate PDF: portrait A4 by default; named @page rules preserve configured
    // full-page instruction orientations.
    return Buffer.from(
      await page.pdf({
        width: '210mm',
        height: '297mm',
        printBackground: true,
        margin: { top: 0, right: 0, bottom: 0, left: 0 },
        preferCSSPageSize: true,
      })
    );
  } finally {
    await browser.close().catch(() => {});
  }
}
