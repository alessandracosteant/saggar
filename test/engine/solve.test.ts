import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  contrastRatio,
  deltaEOKHex,
  directionAgainst,
  directionalContrast,
  hexToOklch,
  InfeasibleError,
  isOklchInGamut,
  luminanceAt,
  parseHex,
  relativeLuminance,
  solveContrastColor,
  solveLightness,
} from '../../src/engine/index.ts';

const IVORY = '#FAF9F5';
const SLATE = '#141413';

describe('quantization rule', () => {
  it('rejects #B65838 for clay-on-ivory at 4.5 and returns a hex that passes', () => {
    const clay = hexToOklch('#D97757');
    const r = solveContrastColor({ h: clay.h, C: clay.C, against: IVORY, target: 4.5 });
    expect(r.Lstar).toBeCloseTo(0.5691, 4);
    expect(r.rejected).toContain('#B65838');
    expect(r.hex).not.toBe('#B65838');
    expect(contrastRatio(r.hex, IVORY)).toBeGreaterThanOrEqual(4.5);
    // It is still (visually) the same color: well below one JND (0.02).
    expect(deltaEOKHex(r.hex, '#B65838')).toBeLessThan(0.02);
    expect(r.hex).toMatchInlineSnapshot(`"#B65738"`);
  });

  it('steps L away from the background when no rounding passes', () => {
    // A target placed so that the exact boundary sits between two hex levels on every channel
    // is hard to construct by hand; instead force it: accept nothing until the color is darker.
    const clay = hexToOklch('#D97757');
    const r = solveContrastColor({ h: clay.h, C: clay.C, against: IVORY, target: 4.5, min: 4.6 });
    expect(r.steps).toBeGreaterThan(0);
    expect(contrastRatio(r.hex, IVORY)).toBeGreaterThanOrEqual(4.6);
  });
});

describe('solveLightness', () => {
  it('lands exactly on the target when the boundary is interior', () => {
    const L = solveLightness({ h: 38.8, C: 0.131, against: IVORY, target: 4.5 });
    const y = luminanceAt(L, 0.131, 38.8);
    const c = directionalContrast(y, relativeLuminance(parseHex(IVORY)), 'darker');
    expect(c).toBeGreaterThanOrEqual(4.5);
    expect(c - 4.5).toBeLessThan(1e-9);
  });

  it('throws InfeasibleError instead of silently lowering a threshold', () => {
    expect(() => solveLightness({ h: 95, C: 0, against: '#777777', target: 7 })).toThrow(
      InfeasibleError,
    );
  });

  it('property: every solved token is in gamut and meets its minimum on the final hex', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 359.9, noNaN: true }),
        fc.double({ min: 0, max: 0.15, noNaN: true }),
        fc.constantFrom(IVORY, SLATE, '#1A1917', '#F0EEE6', '#2A2926'),
        fc.double({ min: 3, max: 9, noNaN: true }),
        (h, C, against, target) => {
          let r;
          try {
            r = solveContrastColor({ h, C, against, target });
          } catch (e) {
            if (e instanceof InfeasibleError) return; // reported, never hidden
            throw e;
          }
          expect(isOklchInGamut(r.ideal)).toBe(true);
          expect(r.direction).toBe(directionAgainst(against));
          expect(contrastRatio(r.hex, against)).toBeGreaterThanOrEqual(target);
          expect(r.steps).toBeLessThanOrEqual(5);
        },
      ),
      { numRuns: 300 },
    );
  });
});
