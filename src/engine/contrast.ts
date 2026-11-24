import { parseHex, toLinear } from './srgb.ts';
import type { LinearRgb, Srgb } from './types.ts';

/**
 * WCAG 2.x relative luminance: Y = 0.2126 R + 0.7152 G + 0.0722 B on linearized channels.
 * (WCAG 2.0/2.1 print the linearization threshold as 0.03928 instead of 0.04045; for 8-bit
 * values the two give identical results — see test/engine/contrast.test.ts.)
 */
export function luminanceOfLinear([r, g, b]: LinearRgb): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const relativeLuminance = (c: Srgb): number => luminanceOfLinear(toLinear(c));

/** WCAG contrast ratio from two luminances, (Y_light + 0.05) / (Y_dark + 0.05), in [1, 21]. */
export function contrastOfLuminances(y1: number, y2: number): number {
  const hi = Math.max(y1, y2);
  const lo = Math.min(y1, y2);
  return (hi + 0.05) / (lo + 0.05);
}

export function contrastRatio(a: Srgb | string, b: Srgb | string): number {
  const ya = relativeLuminance(typeof a === 'string' ? parseHex(a) : a);
  const yb = relativeLuminance(typeof b === 'string' ? parseHex(b) : b);
  return contrastOfLuminances(ya, yb);
}

/** Which way a text color must move to gain contrast on this background. */
export type Direction = 'darker' | 'lighter';

/**
 * The side with more headroom: on a light background text gets darker, on a dark one lighter.
 * (Pure black vs pure white against the background, whichever gives the higher ratio.)
 */
export function directionAgainst(background: Srgb | string): Direction {
  const y = relativeLuminance(typeof background === 'string' ? parseHex(background) : background);
  return contrastOfLuminances(y, 0) >= contrastOfLuminances(y, 1) ? 'darker' : 'lighter';
}

/**
 * "Directional" contrast: the WCAG ratio when the text is on the requested side of the
 * background, and a value below 1 when it is on the wrong side. Unlike the symmetric ratio,
 * it is monotone in the text luminance, which is what makes bisection valid.
 */
export function directionalContrast(yText: number, yBackground: number, dir: Direction): number {
  return dir === 'darker'
    ? (yBackground + 0.05) / (yText + 0.05)
    : (yText + 0.05) / (yBackground + 0.05);
}
