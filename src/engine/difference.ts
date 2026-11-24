import { hexToOklab } from './oklab.ts';
import type { Oklab } from './types.ts';

/** ΔE_OK: Euclidean distance in OKLab. A just-noticeable difference is ≈ 0.02 (CSS Color 4). */
export function deltaEOK(x: Oklab, y: Oklab): number {
  return Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b);
}

export const deltaEOKHex = (a: string, b: string): number => deltaEOK(hexToOklab(a), hexToOklab(b));
