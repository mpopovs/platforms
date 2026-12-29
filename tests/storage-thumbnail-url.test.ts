import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const { getStorageThumbnailUrl } = require('../lib/file-urls');

const publicUrl = '/files/processed-textures/a/b/texture.webp';

describe('getStorageThumbnailUrl', () => {
  test('asks for a resized copy with width+quality', () => {
    const result = getStorageThumbnailUrl(publicUrl, { width: 2048, quality: 75 });
    assert.ok(result.startsWith('/files/processed-textures/a/b/texture.webp?'));
    const params = new URL(result, 'http://test').searchParams;
    assert.equal(params.get('width'), '2048');
    assert.equal(params.get('quality'), '75');
  });

  test('does NOT set height unless it is explicitly requested', () => {
    // Regression guard: forcing a square crop on a real (non-square) model
    // texture would visibly distort it. height must be opt-in only.
    const result = getStorageThumbnailUrl(publicUrl, { width: 2048, quality: 75 });
    const params = new URL(result, 'http://test').searchParams;
    assert.equal(params.get('height'), null);
  });

  test('sets height only when it is explicitly requested (square admin thumbnails)', () => {
    const result = getStorageThumbnailUrl(publicUrl, { width: 300, height: 300 });
    const params = new URL(result, 'http://test').searchParams;
    assert.equal(params.get('height'), '300');
  });

  test('passes through addresses that are not stored files unchanged (e.g. local:// placeholders)', () => {
    assert.equal(getStorageThumbnailUrl('local://indexeddb', { width: 300 }), 'local://indexeddb');
    assert.equal(getStorageThumbnailUrl('', { width: 300 }), '');
  });

  test('defaults width to 300 and quality to 60 when omitted', () => {
    const result = getStorageThumbnailUrl(publicUrl);
    const params = new URL(result, 'http://test').searchParams;
    assert.equal(params.get('width'), '300');
    assert.equal(params.get('quality'), '60');
  });
});
