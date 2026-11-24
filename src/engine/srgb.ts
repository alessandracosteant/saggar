import type { LinearRgb, Srgb } from './types.ts';

/**
 * sRGB transfer function, encoded → linear (IEC 61966-2-1).
 * Below the threshold the curve is a straight line, above it a 2.4 power law.
 */
export function decodeChannel(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Inverse of {@link decodeChannel}: linear → encoded. */
export function encodeChannel(c: number): number {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
}

export function toLinear([r, g, b]: Srgb): LinearRgb {
  return [decodeChannel(r), decodeChannel(g), decodeChannel(b)];
}

export function fromLinear([r, g, b]: LinearRgb): Srgb {
  return [encodeChannel(r), encodeChannel(g), encodeChannel(b)];
}

const HEX = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i;

/** Parses `#rrggbb` or `#rrggbbaa`. The alpha byte, if present, is ignored here (see alpha.ts). */
export function parseHex(hex: string): Srgb {
  const m = HEX.exec(hex);
  if (!m) throw new Error(`Invalid hex color: ${hex}`);
  return [parseInt(m[1]!, 16) / 255, parseInt(m[2]!, 16) / 255, parseInt(m[3]!, 16) / 255];
}

/** The three 8-bit channel values of a color. */
export type Bytes = readonly [number, number, number];

export function bytesToHex([r, g, b]: Bytes): string {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0').toUpperCase()).join('');
}

export function bytesToSrgb([r, g, b]: Bytes): Srgb {
  return [r / 255, g / 255, b / 255];
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/** Nearest 8-bit hex for an encoded sRGB color (channels are clamped to [0, 1]). */
export function toHex(srgb: Srgb): string {
  return bytesToHex(srgb.map((c) => Math.round(clamp01(c) * 255)) as unknown as Bytes);
}

/**
 * The (up to) 8 hex colors obtained by rounding each channel down or up.
 * The quantization rule in solve.ts chooses among these.
 */
export function floorCeilCandidates(srgb: Srgb): Bytes[] {
  const options = srgb.map((c) => {
    const x = clamp01(c) * 255;
    return [...new Set([Math.floor(x), Math.ceil(x)])];
  });
  const out: Bytes[] = [];
  for (const r of options[0]!)
    for (const g of options[1]!) for (const b of options[2]!) out.push([r, g, b]);
  return out;
}
