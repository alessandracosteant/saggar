import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  composite,
  deltaEOK,
  floorCeilCandidates,
  maximin,
  minVisibleAlpha,
  optimizeTint,
  parseHex,
  relativeLuminance,
  seenAs,
  type Vision,
} from '../../src/engine/index.ts';

const ALL: Vision[] = ['normal', 'protanopia', 'deuteranopia', 'tritanopia', 'tritanopiaBrettel'];

// Regression: ΔE is not monotone in alpha (Brettel). A binary search returned 47 / 85 here.
const NON_MONOTONE: [string, string, number, number][] = [
  ['#CE0200', '#1A1917', 0.015, 44],
  ['#4A0000', '#1A1917', 0.015, 80],
];

/** Reference implementation: plain linear scan over every alpha. */
function linearScan(
  tint: string,
  base: string,
  dE: number,
  visions: Vision[],
  max: number,
): number {
  const b = parseHex(base);
  for (let k = 1; k <= max; k++) {
    const cands = floorCeilCandidates(composite(parseHex(tint), k / 255, b));
    const worst = Math.min(
      ...cands.flatMap((bytes) =>
        visions.map((v) =>
          deltaEOK(
            seenAs(bytes.map((x) => x / 255) as unknown as [number, number, number], v),
            seenAs(b, v),
          ),
        ),
      ),
    );
    if (worst >= dE) return k;
  }
  return -1;
}

const hex = fc
  .tuple(
    fc.integer({ min: 0, max: 255 }),
    fc.integer({ min: 0, max: 255 }),
    fc.integer({ min: 0, max: 255 }),
  )
  .map(
    (c) =>
      '#' +
      c
        .map((v) => v.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase(),
  );

describe('minVisibleAlpha agrees with a reference linear scan', () => {
  it('on random tints and bases, all four visions', () => {
    fc.assert(
      fc.property(
        hex,
        fc.constantFrom('#FAF9F5', '#1A1917', '#F4F2EE'),
        fc.constantFrom(0.015, 0.04, 0.06),
        (tint, base, dE) => {
          expect(minVisibleAlpha(tint, base, dE, ALL, 0x60)).toBe(
            linearScan(tint, base, dE, ALL, 0x60),
          );
        },
      ),
      { numRuns: 150 },
    );
  });
});

describe('optimizeTint', () => {
  it('light: maximizes composite luminance among visible tints in the hue range', () => {
    const r = optimizeTint({
      base: '#FAF9F5',
      deltaE: 0.06,
      visions: ALL,
      objective: 'maxY',
      maxAlpha: 0x60,
      hues: [90, 92, 94],
    });
    expect(r.deltaE).toBeGreaterThanOrEqual(0.06);
    expect(r.tint.h).toBeGreaterThanOrEqual(90);
    expect(r.tint.h).toBeLessThanOrEqual(94);
    // A blue tint at the same visibility costs more luminance.
    const blue = optimizeTint({
      base: '#FAF9F5',
      deltaE: 0.06,
      visions: ALL,
      objective: 'maxY',
      maxAlpha: 0x60,
      hues: [250],
    });
    expect(r.compositeY).toBeGreaterThan(blue.compositeY);
  });

  it('dark: never darker than the base', () => {
    const r = optimizeTint({
      base: '#1A1917',
      deltaE: 0.06,
      visions: ALL,
      objective: 'minY',
      maxAlpha: 0x60,
      hues: [260, 265, 270],
    });
    expect(r.compositeY).toBeGreaterThanOrEqual(relativeLuminance(parseHex('#1A1917')) - 1e-12);
  });
});

describe('maximin', () => {
  it('finds the spread that maximizes the smallest gap, deterministically', () => {
    const options = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const items = ['a', 'b', 'c'].map((id) => ({
      id,
      options,
      design: 5,
      cost: (x: number) => (x - 5) ** 2,
    }));
    const r = maximin(items, (x, y) => ({ value: Math.abs(x - y), label: 'gap' }));
    expect(r.min).toBe(5); // 0, 5, 10
    expect([...r.choice].sort((x, y) => x - y)).toEqual([0, 5, 10]);
    expect(maximin(items, (x, y) => ({ value: Math.abs(x - y), label: 'gap' }))).toEqual(r);
  });

  it('breaks ties towards the design', () => {
    const items = ['a', 'b'].map((id, i) => ({
      id,
      options: [0, 1, 2, 3],
      design: i === 0 ? 0 : 3,
      cost: (x: number) => (i === 0 ? x : 3 - x),
    }));
    const r = maximin(items, (x, y) => ({ value: Math.min(1, Math.abs(x - y)), label: 'capped' }));
    expect(r.choice).toEqual([0, 3]);
  });
});

describe('minVisibleAlpha regression: non-monotone visibility', () => {
  it.each(NON_MONOTONE)('%s on %s at ΔE %s → smallest alpha %s', (tint, base, dE, k) => {
    expect(minVisibleAlpha(tint, base, dE, ALL, 0x60)).toBe(k);
    expect(linearScan(tint, base, dE, ALL, 0x60)).toBe(k);
  });
});
