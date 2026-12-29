import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ARUCO_MARKER_COUNT, generateArucoMarkerSVG } from '../lib/aruco-markers';

test('every printed marker matches the dictionary that the camera page detects with', () => {
  const dictionary = JSON.parse(fs.readFileSync('public/markers/dict.json', 'utf8'))['6x6_1000'] as number[][];
  for (let id = 0; id < ARUCO_MARKER_COUNT; id++) {
    // Bytes hold 8 of the 36 cells each, and the last one the remaining 4.
    const expected = dictionary[id].map((byte, i) => byte.toString(2).padStart(i === 4 ? 4 : 8, '0')).join('');
    assert.equal(readMarker(generateArucoMarkerSVG(id)), expected, `marker ${id}`);
  }
});

/** The 6x6 cells of a marker drawing, 1 for white. */
function readMarker(svg: string): string {
  const cells = Array<string>(36).fill('0');
  for (const [, attributes] of svg.matchAll(/<rect([^>]*)>/g)) {
    const read = (name: string) => Number(new RegExp(`\\b${name}="([\\d.]+)"`).exec(attributes)?.[1] ?? 0);
    if (!/fill="(white|#fff(fff)?)"/i.test(attributes)) continue;
    cells[(read('y') - 1) * 6 + read('x') - 1] = '1'; // Column and row 0 are the black border.
  }
  return cells.join('');
}
