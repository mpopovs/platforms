import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  GRID_PRESETS,
  MAX_EXHIBITION_CELLS,
  createDefaultCellConfig,
  normalizeWaterfallConfig,
  normalizeModelScale,
  advanceWaterfallProgress,
  waterfallLoopPeriod,
  DEFAULT_WATERFALL_CONFIG,
  WATERFALL_SPEED_MIN,
  WATERFALL_SPEED_MAX,
  WATERFALL_LOOP_GAP_MAX,
  WATERFALL_LOOP_GAP_TEXT_MAX_LENGTH,
  WATERFALL_LOOP_GAP_TEXT_SIZE_MIN,
  WATERFALL_LOOP_GAP_TEXT_SIZE_MAX,
  waterfallLoopGapTextFontSize,
  contrastingTextColor,
  MODEL_SCALE_MIN,
  MODEL_SCALE_MAX,
  normalizeBackgroundColor,
  nextTextureChangeDelayMs,
  cyclingUsesInterval,
  nextCycleIndex,
  newestRotateCount,
  DEFAULT_NEWEST_ROTATE_COUNT,
  NEWEST_ROTATE_COUNT_MIN,
  NEWEST_ROTATE_COUNT_MAX,
  normalizeRandomTextureTiming,
  RANDOM_TEXTURE_TIMING_SPREAD,
  normalizeTextureChangeBlink,
  DEFAULT_TEXTURE_CHANGE_BLINK,
  TEXTURE_CHANGE_BLINK_FRAMES_MIN,
  TEXTURE_CHANGE_BLINK_FRAMES_MAX,
  type GridPresetKey,
} from '../lib/types/exhibition';

describe('exhibition grid presets', () => {
  test('4x5 preset has exactly 20 cells (the documented max)', () => {
    assert.equal(GRID_PRESETS['4x5'].cells.length, 20);
    assert.equal(GRID_PRESETS['4x5'].cells.length, MAX_EXHIBITION_CELLS);
  });

  test('every preset has unique, in-bounds cell ids and coordinates', () => {
    const keys = Object.keys(GRID_PRESETS) as GridPresetKey[];
    for (const key of keys) {
      const layout = GRID_PRESETS[key];
      const ids = new Set<string>();
      for (const cell of layout.cells) {
        assert.ok(!ids.has(cell.id), `duplicate cell id ${cell.id} in preset ${key}`);
        ids.add(cell.id);
        assert.ok(cell.col >= 0 && cell.col < layout.columns, `col out of bounds in ${key}`);
        assert.ok(cell.row >= 0 && cell.row < layout.rows, `row out of bounds in ${key}`);
        assert.ok((cell.col + (cell.colSpan ?? 1)) <= layout.columns, `colSpan overflows grid in ${key}`);
        assert.ok((cell.row + (cell.rowSpan ?? 1)) <= layout.rows, `rowSpan overflows grid in ${key}`);
      }
    }
  });

  test('uniform presets (non-hero) fill every cell of the grid exactly once', () => {
    const uniformKeys: GridPresetKey[] = ['1x2', '2x2', '2x3', '3x3', '4x4', '4x5'];
    for (const key of uniformKeys) {
      const layout = GRID_PRESETS[key];
      assert.equal(layout.cells.length, layout.columns * layout.rows);
    }
  });

  test("hero layouts reserve a 2x2 span for the hero cell and don't overlap it", () => {
    for (const key of ['hero-plus-5', 'hero-plus-9'] as GridPresetKey[]) {
      const layout = GRID_PRESETS[key];
      const hero = layout.cells.find((c) => c.id === 'cell-hero')!;
      assert.ok(hero, `${key} must have a cell-hero`);
      assert.equal(hero.colSpan, 2);
      assert.equal(hero.rowSpan, 2);

      for (const cell of layout.cells) {
        if (cell.id === 'cell-hero') continue;
        const overlapsHero = cell.col < 2 && cell.row < 2;
        assert.ok(!overlapsHero, `${key}: cell ${cell.id} overlaps the hero span`);
      }
    }
  });

  test('hero-plus-5 places exactly 5 extra cells, hero-plus-9 places exactly 9', () => {
    assert.equal(GRID_PRESETS['hero-plus-5'].cells.length - 1, 5);
    assert.equal(GRID_PRESETS['hero-plus-9'].cells.length - 1, 9);
  });
});

describe('createDefaultCellConfig', () => {
  test('defaults to a safe, non-destructive texture mode and sane rotation', () => {
    const cell = createDefaultCellConfig('cell-0-0', 'viewer_1', 'model_1');
    assert.equal(cell.cellId, 'cell-0-0');
    assert.equal(cell.viewerId, 'viewer_1');
    assert.equal(cell.modelId, 'model_1');
    assert.equal(cell.textureMode, 'original-locked');
    assert.equal(cell.rotation.enabled, true);
    assert.ok(cell.rotation.speed > 0);
    assert.ok(cell.cycling.intervalSec > 0);
  });
});

describe('normalizeWaterfallConfig', () => {
  test('rows saved before waterfall existed get the disabled default', () => {
    assert.deepEqual(normalizeWaterfallConfig(undefined), DEFAULT_WATERFALL_CONFIG);
    assert.deepEqual(normalizeWaterfallConfig(null), DEFAULT_WATERFALL_CONFIG);
    assert.equal(DEFAULT_WATERFALL_CONFIG.enabled, false);
  });

  test('keeps valid settings and clamps speed and loop gap into the supported range', () => {
    const valid = {
      enabled: true,
      speed: 12.5,
      loopGap: 30,
      loopGapText: 'Hello',
      loopGapTextSize: 60,
      loopGapTextColor: '#ffaa00',
      loopGapTextFont: 'serif' as const,
    };
    assert.deepEqual(normalizeWaterfallConfig(valid), valid);
    assert.equal(normalizeWaterfallConfig({ enabled: true, speed: 0 }).speed, WATERFALL_SPEED_MIN);
    assert.equal(normalizeWaterfallConfig({ enabled: true, speed: 1000 }).speed, WATERFALL_SPEED_MAX);
    assert.equal(normalizeWaterfallConfig({ enabled: true, loopGap: -10 }).loopGap, 0);
    assert.equal(normalizeWaterfallConfig({ enabled: true, loopGap: 500 }).loopGap, WATERFALL_LOOP_GAP_MAX);
  });

  test('waterfall configs saved before loop gap existed stay seamless', () => {
    assert.equal(normalizeWaterfallConfig({ enabled: true, speed: 5 }).loopGap, 0);
  });

  test('loop gap text is empty for configs saved before it existed, and capped in length', () => {
    assert.equal(normalizeWaterfallConfig({ enabled: true, loopGap: 30 }).loopGapText, '');
    assert.equal(normalizeWaterfallConfig({ enabled: true, loopGapText: 42 } as any).loopGapText, '');
    assert.equal(normalizeWaterfallConfig({ loopGapText: 'Line one\nLine two' }).loopGapText, 'Line one\nLine two');
    assert.equal(
      normalizeWaterfallConfig({ loopGapText: 'x'.repeat(WATERFALL_LOOP_GAP_TEXT_MAX_LENGTH + 50) }).loopGapText.length,
      WATERFALL_LOOP_GAP_TEXT_MAX_LENGTH
    );
  });

  test('loop gap text shrinks to fit more lines or a longer line, in px of the gap box', () => {
    const size = (lines: string[]) => waterfallLoopGapTextFontSize(lines, 100, 1920, 300);
    assert.ok(size(['Hello', 'World']) < size(['Hello']));
    assert.ok(size(['x'.repeat(100)]) < size(['Hello']));
    // One short line in a wide, 100px-tall gap: limited by the height, 70% of it at 1.2 line height.
    assert.ok(Math.abs(waterfallLoopGapTextFontSize(['Hi'], 100, 1920, 100) - (0.7 * 100) / 1.2) < 1e-9);
    assert.equal(waterfallLoopGapTextFontSize(['Hello'], 100, 0, 0), 0);
  });

  test('loop gap text size, colour and font fall back to fill-the-space, automatic colour and the default font', () => {
    const saved = normalizeWaterfallConfig({ enabled: true, loopGap: 30, loopGapText: 'Hello' });
    assert.equal(saved.loopGapTextSize, 100);
    assert.equal(saved.loopGapTextColor, '');
    assert.equal(saved.loopGapTextFont, 'default');

    const bad = normalizeWaterfallConfig({ loopGapTextSize: 'big', loopGapTextColor: 'red', loopGapTextFont: 'toString' } as any);
    assert.equal(bad.loopGapTextSize, 100);
    assert.equal(bad.loopGapTextColor, '');
    assert.equal(bad.loopGapTextFont, 'default');

    assert.equal(normalizeWaterfallConfig({ loopGapTextSize: 1 }).loopGapTextSize, WATERFALL_LOOP_GAP_TEXT_SIZE_MIN);
    assert.equal(normalizeWaterfallConfig({ loopGapTextSize: 500 }).loopGapTextSize, WATERFALL_LOOP_GAP_TEXT_SIZE_MAX);
    assert.equal(normalizeWaterfallConfig({ loopGapTextColor: '#FFAA00' }).loopGapTextColor, '#ffaa00');
  });

  test('a smaller loop gap text size scales the fitted size down', () => {
    const full = waterfallLoopGapTextFontSize(['Hello'], 100, 1920, 300);
    assert.ok(Math.abs(waterfallLoopGapTextFontSize(['Hello'], 50, 1920, 300) - full / 2) < 1e-9);
    assert.ok(Math.abs(waterfallLoopGapTextFontSize(['Hello'], 10, 1920, 300) - full / 10) < 1e-9);
  });

  test('loop gap text colour contrasts with the background', () => {
    assert.equal(contrastingTextColor('#000000'), '#ffffff');
    assert.equal(contrastingTextColor('#ffffff'), '#000000');
    assert.equal(contrastingTextColor('#ffee88'), '#000000');
    assert.equal(contrastingTextColor('#102040'), '#ffffff');
  });

  test('rejects malformed imported values', () => {
    const cfg = normalizeWaterfallConfig({ enabled: 'yes', speed: 'fast', loopGap: 'big' } as any);
    assert.deepEqual(cfg, DEFAULT_WATERFALL_CONFIG);
    assert.equal(normalizeWaterfallConfig({ enabled: true, speed: Number.NaN }).speed, DEFAULT_WATERFALL_CONFIG.speed);
  });
});

describe('advanceWaterfallProgress', () => {
  test('speed is percent of the grid height per second', () => {
    assert.ok(Math.abs(advanceWaterfallProgress(0, 5, 1) - 0.05) < 1e-9);
    assert.ok(Math.abs(advanceWaterfallProgress(0.5, 10, 2) - 0.7) < 1e-9);
  });

  test('wraps around to stay within [0, 1) with no loop gap', () => {
    const next = advanceWaterfallProgress(0.95, 10, 1);
    assert.ok(Math.abs(next - 0.05) < 1e-9);
    assert.equal(advanceWaterfallProgress(0.5, 50, 1), 0);
    assert.ok(advanceWaterfallProgress(0.02, -5, 1) >= 0);
  });

  test('a loop gap lengthens the loop without changing how fast content moves', () => {
    assert.equal(waterfallLoopPeriod(0), 1);
    assert.equal(waterfallLoopPeriod(50), 1.5);
    // 0.95 + 0.1 = 1.05 is still inside a 1.5-grid-height loop...
    assert.ok(Math.abs(advanceWaterfallProgress(0.95, 10, 1, 50) - 1.05) < 1e-9);
    // ...and wraps only past the gap.
    assert.ok(Math.abs(advanceWaterfallProgress(1.45, 10, 1, 50) - 0.05) < 1e-9);
  });

  test('shrinking the loop gap re-wraps an offset that is now past the end', () => {
    assert.ok(Math.abs(advanceWaterfallProgress(1.4, 5, 0, 0) - 0.4) < 1e-9);
  });
});

describe('normalizeModelScale', () => {
  test('defaults to 1 for rows saved before object size existed or malformed values', () => {
    assert.equal(normalizeModelScale(undefined), 1);
    assert.equal(normalizeModelScale('huge'), 1);
    assert.equal(normalizeModelScale(Number.NaN), 1);
  });

  test('clamps into the supported range', () => {
    assert.equal(normalizeModelScale(1.5), 1.5);
    assert.equal(normalizeModelScale(0), MODEL_SCALE_MIN);
    assert.equal(normalizeModelScale(99), MODEL_SCALE_MAX);
  });
});

describe('normalizeBackgroundColor', () => {
  test('keeps #rrggbb colours (lower-cased) and defaults to black', () => {
    assert.equal(normalizeBackgroundColor('#FFAA00'), '#ffaa00');
    assert.equal(normalizeBackgroundColor(undefined), '#000000');
  });

  test('rejects anything that is not a 6-digit hex colour', () => {
    for (const bad of ['red', '#fff', '#12345g', 'url(x)', 123, null]) {
      assert.equal(normalizeBackgroundColor(bad), '#000000');
    }
  });
});

describe('normalizeTextureChangeBlink', () => {
  test('off by default, including for exhibitions saved before the option existed', () => {
    assert.deepEqual(normalizeTextureChangeBlink(undefined), DEFAULT_TEXTURE_CHANGE_BLINK);
    assert.equal(DEFAULT_TEXTURE_CHANGE_BLINK.enabled, false);
  });

  test('frame count is a whole number within the supported range', () => {
    assert.deepEqual(normalizeTextureChangeBlink({ enabled: true, frames: 10 }), { enabled: true, frames: 10 });
    assert.equal(normalizeTextureChangeBlink({ enabled: true, frames: 2.6 }).frames, 3);
    assert.equal(normalizeTextureChangeBlink({ enabled: true, frames: 0 }).frames, TEXTURE_CHANGE_BLINK_FRAMES_MIN);
    assert.equal(normalizeTextureChangeBlink({ enabled: true, frames: 999 }).frames, TEXTURE_CHANGE_BLINK_FRAMES_MAX);
    assert.equal(normalizeTextureChangeBlink({ enabled: 'yes', frames: 'many' } as any).enabled, false);
  });
});

describe('texture change timing', () => {
  test('only cycle and random strategies change on a timer', () => {
    assert.equal(cyclingUsesInterval('cycle'), true);
    assert.equal(cyclingUsesInterval('random'), true);
    assert.equal(cyclingUsesInterval('newest-first'), false);
    assert.equal(cyclingUsesInterval('newest-rotate'), true);
  });

  test('rotate newest takes turns between only the newest few uploads', () => {
    const cycling = { strategy: 'newest-rotate' as const, intervalSec: 10, newestCount: 3 };
    const seen = [0];
    for (let i = 0; i < 7; i++) seen.push(nextCycleIndex(cycling, seen[seen.length - 1], 20));
    assert.deepEqual(seen, [0, 1, 2, 0, 1, 2, 0, 1]);
    // Fewer uploads than the count: rotates through all of them.
    assert.equal(nextCycleIndex(cycling, 1, 2), 0);
    // An index left over from a larger count wraps back into the window.
    assert.equal(nextCycleIndex(cycling, 5, 20), 0);
    assert.equal(nextCycleIndex(cycling, 0, 0), 0);
  });

  test('cycle steps through every upload; random never repeats the current one', () => {
    assert.equal(nextCycleIndex({ strategy: 'cycle', intervalSec: 10 }, 4, 5), 0);
    assert.equal(nextCycleIndex({ strategy: 'cycle', intervalSec: 10 }, 2, 5), 3);
    assert.equal(nextCycleIndex({ strategy: 'random', intervalSec: 10 }, 2, 5, () => 0.5), 3);
    assert.equal(nextCycleIndex({ strategy: 'random', intervalSec: 10 }, 2, 5, () => 0.1), 0);
  });

  test('rotate newest count defaults for cells saved before it existed and stays in range', () => {
    assert.equal(newestRotateCount({ strategy: 'newest-rotate', intervalSec: 10 }), DEFAULT_NEWEST_ROTATE_COUNT);
    assert.equal(newestRotateCount({ strategy: 'newest-rotate', intervalSec: 10, newestCount: 1 }), NEWEST_ROTATE_COUNT_MIN);
    assert.equal(newestRotateCount({ strategy: 'newest-rotate', intervalSec: 10, newestCount: 999 }), NEWEST_ROTATE_COUNT_MAX);
    assert.equal(newestRotateCount({ strategy: 'newest-rotate', intervalSec: 10, newestCount: 'x' as any }), DEFAULT_NEWEST_ROTATE_COUNT);
  });

  test('without random timing every wait is exactly the interval (never under 1s)', () => {
    assert.equal(nextTextureChangeDelayMs(12, false), 12_000);
    assert.equal(nextTextureChangeDelayMs(0, false), 1_000);
  });

  test('random timing spreads each wait across the configured range around the interval', () => {
    const low = Math.round(12_000 * (1 - RANDOM_TEXTURE_TIMING_SPREAD));
    const high = Math.round(12_000 * (1 + RANDOM_TEXTURE_TIMING_SPREAD));
    assert.equal(nextTextureChangeDelayMs(12, true, () => 0), low);
    assert.equal(nextTextureChangeDelayMs(12, true, () => 0.5), 12_000);
    assert.equal(nextTextureChangeDelayMs(12, true, () => 0.999999), high);

    const waits = Array.from({ length: 200 }, () => nextTextureChangeDelayMs(12, true));
    assert.ok(waits.every((w) => w >= low && w <= high));
    assert.ok(new Set(waits).size > 100, 'waits differ from one change to the next');
  });

  test('random timing is off for exhibitions saved before the option existed', () => {
    assert.equal(normalizeRandomTextureTiming(undefined), false);
    assert.equal(normalizeRandomTextureTiming('yes'), false);
    assert.equal(normalizeRandomTextureTiming(true), true);
  });
});
