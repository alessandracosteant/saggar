import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { gamutMap, isOklchInGamut, maxChroma } from '../../src/engine/index.ts';

describe('gamut mapping by chroma reduction', () => {
  it('in-gamut chroma at fixed (L, h) is a single interval [0, Cmax] — bisection precondition', () => {
    // Dense grid: L step 0.02, h step 5°, 40 chroma samples per ray.
    for (let L = 0.02; L < 1; L += 0.02) {
      for (let h = 0; h < 360; h += 5) {
        const cmax = maxChroma(L, h);
        for (let k = 0; k <= 40; k++) {
          const C = (k / 40) * 0.4;
          const inside = isOklchInGamut({ L, C, h });
          if (C < cmax - 1e-9) expect(inside, `L=${L} h=${h} C=${C} cmax=${cmax}`).toBe(true);
          if (C > cmax + 1e-9) expect(inside, `L=${L} h=${h} C=${C} cmax=${cmax}`).toBe(false);
        }
      }
    }
  });

  it('keeps L and h, lands in gamut, and only ever lowers chroma', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.001, max: 0.999, noNaN: true }),
        fc.double({ min: 0, max: 0.4, noNaN: true }),
        fc.double({ min: 0, max: 359.9, noNaN: true }),
        (L, C, h) => {
          const m = gamutMap({ L, C, h });
          expect(m.L).toBe(L);
          expect(m.h).toBe(h);
          expect(m.C).toBeLessThanOrEqual(C);
          expect(isOklchInGamut(m)).toBe(true);
          // Maximal: a little more chroma would leave the gamut (unless untouched).
          if (m.C < C) expect(isOklchInGamut({ L, C: m.C + 1e-6, h })).toBe(false);
        },
      ),
    );
  });

  it('leaves in-gamut colors untouched', () => {
    const clay = { L: 0.672, C: 0.131, h: 38.8 };
    expect(gamutMap(clay)).toBe(clay);
  });
});
