import { describe, expect, it } from 'vitest';
import {
  composite,
  maxAlphaByte,
  parseHex,
  withAlpha,
  worstContrastOverComposite,
} from '../../src/engine/index.ts';

describe('alpha compositing (encoded sRGB, like Electron)', () => {
  it('interpolates channel values', () => {
    const fg = parseHex('#D97757');
    const bg = parseHex('#FAF9F5');
    expect(composite(fg, 0, bg)).toEqual(bg);
    expect(composite(fg, 1, bg)).toEqual(fg);
    // 50 %: halfway in ENCODED values, e.g. red channel (217 + 250) / 2 = 233.5
    expect(composite(fg, 0.5, bg)[0]! * 255).toBeCloseTo(233.5, 10);
  });

  it('formats #rrggbbaa', () => {
    expect(withAlpha('#d97757', 0x33)).toBe('#D9775733');
    expect(() => withAlpha('#D97757', 256)).toThrow();
  });

  it('maxAlphaByte is the exact boundary: k passes, k + 1 fails', () => {
    const req = [{ text: '#3D3929', min: 7 }];
    const k = maxAlphaByte('#D97757', '#FAF9F5', req);
    expect(k).toBeGreaterThan(0);
    expect(k).toBeLessThan(255);
    expect(worstContrastOverComposite('#3D3929', '#D97757', k, '#FAF9F5')).toBeGreaterThanOrEqual(
      7,
    );
    expect(worstContrastOverComposite('#3D3929', '#D97757', k + 1, '#FAF9F5')).toBeLessThan(7);
  });

  it('returns -1 when the text already fails on the bare base', () => {
    expect(maxAlphaByte('#000000', '#FAF9F5', [{ text: '#D97757', min: 4.5 }])).toBe(-1);
  });
});
