import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  decodeChannel,
  encodeChannel,
  floorCeilCandidates,
  parseHex,
  toHex,
} from '../../src/engine/index.ts';

describe('sRGB transfer function', () => {
  it('matches reference values', () => {
    expect(decodeChannel(0)).toBe(0);
    expect(decodeChannel(1)).toBeCloseTo(1, 15);
    // 0.5 encoded ≈ 0.2140 linear: "mid grey" is much darker in light terms.
    expect(decodeChannel(0.5)).toBeCloseTo(0.214041, 6);
    // Linear segment below the threshold.
    expect(decodeChannel(10 / 255)).toBeCloseTo(10 / 255 / 12.92, 15);
  });

  it('round-trips every 8-bit value', () => {
    for (let i = 0; i <= 255; i++) {
      expect(encodeChannel(decodeChannel(i / 255)) * 255).toBeCloseTo(i, 9);
    }
  });

  it('is continuous at the threshold (both segments agree within 1e-6)', () => {
    const t = 0.04045;
    expect(Math.abs(t / 12.92 - ((t + 0.055) / 1.055) ** 2.4)).toBeLessThan(1e-6);
  });
});

describe('hex', () => {
  it('parses and formats', () => {
    expect(parseHex('#D97757')).toEqual([217 / 255, 119 / 255, 87 / 255]);
    expect(parseHex('#d97757cc')).toEqual(parseHex('#D97757'));
    expect(toHex(parseHex('#d97757'))).toBe('#D97757');
    expect(() => parseHex('D97757')).toThrow();
  });

  it('floor/ceil candidates bracket the value and are at most 8', () => {
    fc.assert(
      fc.property(
        fc.tuple(
          fc.double({ min: 0, max: 1, noNaN: true }),
          fc.double({ min: 0, max: 1, noNaN: true }),
          fc.double({ min: 0, max: 1, noNaN: true }),
        ),
        (srgb) => {
          const c = floorCeilCandidates(srgb);
          expect(c.length).toBeGreaterThanOrEqual(1);
          expect(c.length).toBeLessThanOrEqual(8);
          for (const bytes of c) {
            bytes.forEach((v, i) => expect(Math.abs(v - srgb[i]! * 255)).toBeLessThanOrEqual(1));
          }
        },
      ),
    );
  });
});
