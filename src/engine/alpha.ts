import { contrastRatio } from './contrast.ts';
import { floorCeilCandidates, bytesToSrgb, parseHex, toHex } from './srgb.ts';
import type { Srgb } from './types.ts';

/**
 * Alpha compositing as Chromium/Electron does it for the workbench: a straight blend of the
 * gamma-ENCODED channels, c = α·fg + (1 − α)·bg (not in linear light).
 */
export function composite(fg: Srgb, alpha: number, bg: Srgb): Srgb {
  return [0, 1, 2].map((i) => alpha * fg[i]! + (1 - alpha) * bg[i]!) as unknown as Srgb;
}

/** `#rrggbb` + alpha byte → `#rrggbbaa`. */
export function withAlpha(hex: string, alphaByte: number): string {
  if (!Number.isInteger(alphaByte) || alphaByte < 0 || alphaByte > 255) {
    throw new Error(`alpha byte must be an integer in [0, 255], got ${alphaByte}`);
  }
  return toHex(parseHex(hex)) + alphaByte.toString(16).padStart(2, '0').toUpperCase();
}

/**
 * Worst-case contrast of `text` over `overlay` (with alpha byte k) on `base`.
 * The compositor's own rounding is unknown, so every floor/ceil rounding of the
 * composite is checked and the minimum is returned.
 */
export function worstContrastOverComposite(
  text: string,
  overlay: string,
  alphaByte: number,
  base: string,
): number {
  const mixed = composite(parseHex(overlay), alphaByte / 255, parseHex(base));
  const textRgb = parseHex(text);
  return Math.min(
    ...floorCeilCandidates(mixed).map((bytes) => contrastRatio(textRgb, bytesToSrgb(bytes))),
  );
}

export interface AlphaRequirement {
  /** Text color that will be drawn on top of the composite. */
  readonly text: string;
  readonly min: number;
}

/**
 * Largest alpha byte k such that EVERY level 0…k keeps every listed text color at its minimum
 * contrast over the composite. Exhaustive scan, no monotonicity assumption.
 *
 * Why "every level up to k" and not "any level that passes": the passing set need not be
 * contiguous. A black overlay on ivory first kills the contrast of clay text, then — near
 * opacity — restores it (clay on black is 5.9:1). We only want the "tint" region near 0.
 * Returns -1 when even alpha 0 fails (the text already fails on the bare base).
 */
export function maxAlphaByte(
  overlay: string,
  base: string,
  requirements: readonly AlphaRequirement[],
): number {
  let best = -1;
  for (let k = 0; k <= 255; k++) {
    const ok = requirements.every(
      (r) => worstContrastOverComposite(r.text, overlay, k, base) >= r.min,
    );
    if (!ok) break;
    best = k;
  }
  return best;
}
