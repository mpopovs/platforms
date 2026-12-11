import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorksheetFromLayout, wrapWorksheetPages } from '../lib/qr-codes';

describe('classroom worksheet print layout', () => {
  test('places two identical landscape worksheet copies on each portrait A4 sheet', () => {
    const html = wrapWorksheetPages([
      '<div class="template">Worksheet one</div>',
      '<div class="template">Worksheet two</div>',
      '<div class="template">Worksheet three</div>',
    ]);

    assert.match(html, /@page \{ size: A4 portrait; margin: 0; \}/);
    assert.equal((html.match(/class="worksheet-sheet"/g) ?? []).length, 3);
    assert.equal((html.match(/class="worksheet-panel"/g) ?? []).length, 6);
    assert.equal((html.match(/Worksheet one/g) ?? []).length, 2);
    assert.equal((html.match(/Worksheet two/g) ?? []).length, 2);
    assert.equal((html.match(/Worksheet three/g) ?? []).length, 2);
    assert.match(html, /\.worksheet-panel \{ width: 210mm; height: 148\.5mm/);
    assert.match(html, /transform: scale\(0\.7070707\)/);
  });

  test('keeps instruction pages outside the paired worksheet sheets', () => {
    const instruction = '<div class="ws-page instr-page">Instructions</div>';
    const worksheet = '<div class="template">Worksheet</div>';
    const html = wrapWorksheetPages([instruction, worksheet]);

    assert.ok(html.indexOf(instruction) < html.indexOf('class="worksheet-sheet"'));
    assert.equal((html.match(/class="worksheet-panel"/g) ?? []).length, 2);
    assert.match(html, /@page landscape-instr \{ size: A4 landscape; margin: 0; \}/);
  });

  test('keeps native A5 builder layouts at their physical size inside each panel', () => {
    const html = wrapWorksheetPages(['<div class="ws-page worksheet-a5">Builder worksheet</div>']);

    assert.match(html, /\.worksheet-panel > \.worksheet-a5 \{\s+width: 210mm; height: 148\.5mm;\s+transform: none;/);
    assert.equal((html.match(/Builder worksheet/g) ?? []).length, 2);
  });

  test('emits native A5 markup when embedding a builder layout in a classroom PDF', () => {
    const html = generateWorksheetFromLayout(
      { version: 1, defaultLang: 'en', languages: ['en'], elements: [] },
      '',
      null,
      'Model',
      'Classroom',
      undefined,
      0,
      'en',
      'model-1',
      true,
    );

    assert.match(html, /^<div class="ws-page worksheet-a5"/);
  });

  test('uses the saved QR block text size in generated builder layouts', () => {
    const html = generateWorksheetFromLayout(
      {
        version: 1,
        defaultLang: 'en',
        languages: ['en'],
        elements: [{ id: 'qr-1', type: 'qr-zone', scope: 'per-model', x: 0, y: 0, w: 25, h: 25, qrTextSizePt: 9 }],
      },
      '',
      null,
      'Model',
      'Classroom',
      'https://example.test/upload',
    );

    assert.match(html, /font-size:10\.5pt;font-weight:600/);
    assert.match(html, /font-size:9pt;color:#999/);
  });
});