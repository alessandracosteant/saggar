import { oklchToLinear } from './oklab.ts';
import type { LinearRgb, Oklch } from './types.ts';

/**
 * Tolerance for "inside sRGB". Floating-point round-off puts some in-gamut
 * colors (e.g. white) a few 1e-9 outside [0, 1]; that is far below 1/255.
 */
export const GAMUT_EPSILON = 1e-7;

export function isInGamut(rgb: LinearRgb, eps = GAMUT_EPSILON): boolean {
  return rgb.every((c) => c >= -eps && c <= 1 + eps);
}

export const isOklchInGamut = (c: Oklch): boolean => isInGamut(oklchToLinear(c));

const ITERATIONS = 48; // 0.4 / 2^48 ≈ 1.4e-15: far below any visible difference.

/**
 * Largest chroma C such that (L, C, h) is still inside sRGB, by bisection on C.
 * Bisection is valid only if, at fixed L and h, the in-gamut chroma values form one interval
 * [0, Cmax]. That is not a theorem we rely on blindly: test/engine/gamut.test.ts checks it on a
 * dense grid of (L, h) (see docs/math.md).
 */
export function maxChroma(L: number, h: number, upper = 0.4): number {
  if (L <= 0 || L >= 1) return 0;
  if (isOklchInGamut({ L, C: upper, h })) return upper;
  let lo = 0;
  let hi = upper;
  for (let i = 0; i < ITERATIONS; i++) {
    const mid = (lo + hi) / 2;
    if (isOklchInGamut({ L, C: mid, h })) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Gamut mapping by chroma reduction: keep L and h, lower C until the color fits in sRGB.
 * This is the core of the CSS Color 4 algorithm without its "JND clipping" shortcut
 * (we always reduce chroma exactly; see docs/math.md for the difference).
 */
export function gamutMap(c: Oklch): Oklch {
  if (isOklchInGamut(c)) return c;
  return { L: c.L, C: maxChroma(c.L, c.h, c.C), h: c.h };
}
