import { fromLinear, parseHex, toHex, toLinear } from './srgb.ts';
import type { LinearRgb, Oklab, Oklch } from './types.ts';

// Matrices from Björn Ottosson, "A perceptual color space for image processing" (2020),
// https://bottosson.github.io/posts/oklab/ — linear sRGB → LMS → (cube root) → Lab.

export function linearToOklab([r, g, b]: LinearRgb): Oklab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

export function oklabToLinear({ L, a, b }: Oklab): LinearRgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Below this chroma the hue is numerically meaningless; we report h = 0. */
const ACHROMATIC = 1e-7;

export function oklabToOklch({ L, a, b }: Oklab): Oklch {
  const C = Math.hypot(a, b);
  const h = C < ACHROMATIC ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  return { L, C, h };
}

export function oklchToOklab({ L, C, h }: Oklch): Oklab {
  const rad = (h * Math.PI) / 180;
  return { L, a: C * Math.cos(rad), b: C * Math.sin(rad) };
}

export const oklchToLinear = (c: Oklch): LinearRgb => oklabToLinear(oklchToOklab(c));
export const hexToOklab = (hex: string): Oklab => linearToOklab(toLinear(parseHex(hex)));
export const hexToOklch = (hex: string): Oklch => oklabToOklch(hexToOklab(hex));

/** Nearest hex for an OKLCH color. Does NOT gamut-map: clamp only. Use gamut.ts first. */
export const oklchToHex = (c: Oklch): string => toHex(fromLinear(oklchToLinear(c)));
