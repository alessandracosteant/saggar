import { describe, expect, it } from 'vitest';
import {
  bytesToHex,
  composite,
  compositeStack,
  deltaEOKHex,
  floorCeilCandidates,
  minAlphaForVisibility,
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

describe('tint stacks and visibility', () => {
  it('compositeStack folds layers bottom → top', () => {
    const base = '#FAF9F5';
    expect(compositeStack(base, [])).toEqual(parseHex(base));
    const one = compositeStack(base, [{ hex: '#5484B4', alphaByte: 42 }]);
    expect(one).toEqual(composite(parseHex('#5484B4'), 42 / 255, parseHex(base)));
    const two = compositeStack(base, [
      { hex: '#2F2E28', alphaByte: 8 },
      { hex: '#5484B4', alphaByte: 42 },
    ]);
    expect(two).toEqual(
      composite(
        parseHex('#5484B4'),
        42 / 255,
        composite(parseHex('#2F2E28'), 8 / 255, parseHex(base)),
      ),
    );
  });

  it('minAlphaForVisibility is the exact boundary: k reaches ΔE, k − 1 does not', () => {
    const tint = '#5484B4';
    const base = '#FAF9F5';
    const k = minAlphaForVisibility(tint, base, 0.06);
    const worstAt = (a: number): number =>
      Math.min(
        ...floorCeilCandidates(composite(parseHex(tint), a / 255, parseHex(base))).map((b) =>
          deltaEOKHex(bytesToHex(b), base),
        ),
      );
    expect(k).toBeGreaterThan(1);
    expect(worstAt(k)).toBeGreaterThanOrEqual(0.06);
    expect(worstAt(k - 1)).toBeLessThan(0.06);
  });

  it('returns -1 when the tint cannot be seen even when opaque', () => {
    expect(minAlphaForVisibility('#FAF9F5', '#FAF9F5', 0.01)).toBe(-1);
  });
});
