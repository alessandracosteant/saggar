import { describe, expect, it } from 'vitest';
import { contrastRatio, directionAgainst, relativeLuminance } from '../../src/engine/index.ts';

describe('WCAG contrast', () => {
  it('has the textbook extremes', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 10);
    expect(contrastRatio('#777777', '#777777')).toBe(1);
  });

  it('is symmetric', () => {
    expect(contrastRatio('#D97757', '#FAF9F5')).toBe(contrastRatio('#FAF9F5', '#D97757'));
  });

  it('reproduces the Phase 0 figures', () => {
    expect(contrastRatio('#D97757', '#FAF9F5')).toBeCloseTo(2.96, 2); // clay on ivory: fails 4.5
    expect(contrastRatio('#D97757', '#141413')).toBeCloseTo(5.9, 1); // clay on slate
    expect(contrastRatio('#B65838', '#FAF9F5')).toBeCloseTo(4.4875, 4); // the quantization trap
  });

  it('0.03928 (WCAG 2.0/2.1 text) vs 0.04045 (sRGB spec) thresholds agree on all 8-bit values', () => {
    const old = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    for (let i = 0; i <= 255; i++) {
      const c = i / 255;
      const lum = relativeLuminance([c, c, c]);
      expect(lum).toBe(0.2126 * old(c) + 0.7152 * old(c) + 0.0722 * old(c));
    }
  });

  it('picks the direction with more headroom', () => {
    expect(directionAgainst('#FAF9F5')).toBe('darker');
    expect(directionAgainst('#141413')).toBe('lighter');
  });
});
