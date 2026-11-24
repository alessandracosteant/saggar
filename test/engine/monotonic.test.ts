import { describe, expect, it } from 'vitest';
import { L_FLOOR, luminanceAt, oklchToHex } from '../../src/engine/index.ts';
import { DARK_CHROMA_SCALE, HUES } from '../../src/palette/hues.ts';

/**
 * Bisection on L is only valid if WCAG luminance is monotone in L (at fixed C and h, after
 * gamut mapping) over the search domain [L_FLOOR, 1]. Then directional contrast is monotone
 * too, and any target is crossed exactly once. We check it for:
 *   - every hue in 1° steps, at a spread of chroma values covering everything we use, and
 *   - every palette hue at its exact light/dark chroma, with a finer L grid.
 */
describe('luminance is non-decreasing in L on [L_FLOOR, 1] (bisection precondition)', () => {
  const check = (h: number, C: number, steps: number): void => {
    let prev = -Infinity;
    for (let i = 0; i <= steps; i++) {
      const L = L_FLOOR + (i / steps) * (1 - L_FLOOR);
      const y = luminanceAt(L, C, h);
      expect(y, `h=${h} C=${C} L=${L}`).toBeGreaterThanOrEqual(prev);
      prev = y;
    }
  };

  it('all hues (1° steps), C ∈ {0.02 … 0.16}', { timeout: 120_000 }, () => {
    for (let h = 0; h < 360; h += 1)
      for (const C of [0.02, 0.06, 0.1, 0.13, 0.16]) check(h, C, 200);
  });

  it('palette hues at their exact chroma, L step ≈ 0.0005', { timeout: 120_000 }, () => {
    for (const { h, C } of Object.values(HUES)) {
      check(h, C, 2000);
      check(h, C * DARK_CHROMA_SCALE, 2000);
    }
  });

  it('L_FLOOR costs nothing: below it every hue quantizes to pure black', () => {
    for (let h = 0; h < 360; h += 10) expect(oklchToHex({ L: L_FLOOR, C: 0, h })).toBe('#000000');
  });
});
