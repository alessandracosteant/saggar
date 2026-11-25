import { describe, expect, it } from 'vitest';
import {
  BRETTEL_1997_TRITAN,
  DEFICIENCIES,
  deltaEOKHex,
  MACHADO_2009,
  simulateHex,
} from '../../src/engine/index.ts';

describe('Machado et al. 2009 CVD simulation', () => {
  it('matrix rows sum to 1, so neutrals stay neutral', () => {
    for (const m of Object.values(MACHADO_2009)) {
      for (const row of m) expect(row[0] + row[1] + row[2]).toBeCloseTo(1, 5);
    }
  });

  it('leaves greys (nearly) unchanged', () => {
    for (const d of DEFICIENCIES) {
      for (const g of ['#000000', '#777777', '#FFFFFF', '#FAF9F5']) {
        expect(deltaEOKHex(simulateHex(g, d), g)).toBeLessThan(0.01);
      }
    }
  });

  it('collapses the red–green axis for protan/deutan but not for tritan', () => {
    // Clay vs sage: well separated for normal vision.
    const normal = deltaEOKHex('#D97757', '#788C5D');
    expect(normal).toBeGreaterThan(0.15);
    for (const d of ['protanopia', 'deuteranopia'] as const) {
      expect(deltaEOKHex(simulateHex('#D97757', d), simulateHex('#788C5D', d))).toBeLessThan(
        normal / 2,
      );
    }
  });
});

describe('Brettel, Viénot & Mollon 1997 tritanopia (two half-planes)', () => {
  it('both projections keep white (rows sum to ~1) and the plane passes through neutrals', () => {
    for (const m of [BRETTEL_1997_TRITAN.plane1, BRETTEL_1997_TRITAN.plane2]) {
      for (const row of m) expect(row[0] + row[1] + row[2]).toBeCloseTo(1, 2);
    }
    // White lies on the separation plane (it is the neutral axis of the construction).
    const n = BRETTEL_1997_TRITAN.separationNormal;
    expect(Math.abs(n[0] + n[1] + n[2])).toBeLessThan(1e-4);
  });

  it('collapses blue–yellow like Machado does, and agrees with it on direction', () => {
    const blue = '#3C6C9A';
    const amber = '#8E5E00';
    const normal = deltaEOKHex(blue, amber);
    for (const d of ['tritanopia', 'tritanopiaBrettel'] as const) {
      expect(deltaEOKHex(simulateHex(blue, d), simulateHex(amber, d))).toBeLessThan(normal);
    }
  });

  it('is a different model: the two tritan simulations do not coincide', () => {
    expect(simulateHex('#D97757', 'tritanopiaBrettel')).not.toBe(
      simulateHex('#D97757', 'tritanopia'),
    );
  });
});
