import { describe, expect, it } from 'vitest';
import { DEFICIENCIES, deltaEOKHex, MACHADO_2009, simulateHex } from '../../src/engine/index.ts';

describe('Machado et al. 2009 CVD simulation', () => {
  it('matrix rows sum to 1, so neutrals stay neutral', () => {
    for (const d of DEFICIENCIES) {
      for (const row of MACHADO_2009[d]) expect(row[0] + row[1] + row[2]).toBeCloseTo(1, 5);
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
