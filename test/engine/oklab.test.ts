import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { converter } from 'culori';
import {
  fromLinear,
  hexToOklab,
  hexToOklch,
  linearToOklab,
  oklabToLinear,
  oklabToOklch,
  oklchToOklab,
  toLinear,
  type Srgb,
} from '../../src/engine/index.ts';

const culoriOklab = converter('oklab');
const srgbArb = fc.tuple(
  fc.integer({ min: 0, max: 255 }),
  fc.integer({ min: 0, max: 255 }),
  fc.integer({ min: 0, max: 255 }),
);

describe('OKLab', () => {
  it('reproduces the Phase 0 reference values', () => {
    const near = (hex: string, L: number, C: number, h: number): void => {
      const c = hexToOklch(hex);
      expect(c.L).toBeCloseTo(L, 3);
      expect(c.C).toBeCloseTo(C, 3);
      expect(c.h).toBeCloseTo(h, 1);
    };
    near('#D97757', 0.672, 0.131, 38.8); // clay
    near('#FAF9F5', 0.982, 0.005, 95.1); // ivory
    near('#141413', 0.191, 0.002, 106.6); // slate
    near('#6A9BCC', 0.674, 0.09, 249.3); // blue
    near('#788C5D', 0.612, 0.071, 127.1); // sage
  });

  it('maps white to L = 1 and black to L = 0, both achromatic', () => {
    const w = hexToOklab('#FFFFFF');
    expect(w.L).toBeCloseTo(1, 6);
    expect(Math.hypot(w.a, w.b)).toBeLessThan(1e-6);
    expect(hexToOklab('#000000')).toEqual({ L: 0, a: 0, b: 0 });
  });

  it('agrees with culori (independent implementation) to 1e-4', () => {
    fc.assert(
      fc.property(srgbArb, ([r, g, b]) => {
        const hex = '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
        const ours = hexToOklab(hex);
        const ref = culoriOklab(hex)!;
        expect(Math.abs(ours.L - ref.l)).toBeLessThan(1e-4);
        expect(Math.abs(ours.a - ref.a)).toBeLessThan(1e-4);
        expect(Math.abs(ours.b - ref.b)).toBeLessThan(1e-4);
      }),
      { numRuns: 2000 },
    );
  });

  // Ottosson's matrices are published to 10 digits, so they are not exact inverses: the
  // round-trip error is ~2e-6, about 2000× below one 8-bit step.
  it('round-trips sRGB → OKLab → sRGB with error < 1/255 (in fact < 1e-5) on a 32³ grid', () => {
    let worst = 0;
    for (let r = 0; r < 32; r++)
      for (let g = 0; g < 32; g++)
        for (let b = 0; b < 32; b++) {
          const srgb: Srgb = [r / 31, g / 31, b / 31];
          const back = fromLinear(oklabToLinear(linearToOklab(toLinear(srgb))));
          for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs(back[i]! - srgb[i]!));
        }
    expect(worst).toBeLessThan(1 / 255);
    expect(worst).toBeLessThan(1e-5);
  });

  it('OKLab ↔ OKLCH round-trips', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 1e-4, max: 0.4, noNaN: true }),
        fc.double({ min: 0, max: 359.999, noNaN: true }),
        (L, C, h) => {
          const back = oklabToOklch(oklchToOklab({ L, C, h }));
          expect(back.L).toBeCloseTo(L, 12);
          expect(back.C).toBeCloseTo(C, 12);
          expect(Math.abs(((back.h - h + 540) % 360) - 180)).toBeLessThan(1e-6);
        },
      ),
    );
  });
});
