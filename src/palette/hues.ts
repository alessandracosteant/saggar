/**
 * The hue/chroma vocabulary of Saggar. Hues are shared by both variants ("same theme by day
 * and by night"); only lightness flips, and chroma is scaled down slightly in the dark variant.
 *
 * Reference colors (public, unofficial — verified in Phase 0):
 *   clay  #D97757 → OKLCH (0.672, 0.131, 38.8°)
 *   blue  #6A9BCC → (0.674, 0.090, 249.3°)
 *   sage  #788C5D → (0.612, 0.071, 127.1°)
 *   ivory #FAF9F5 → (0.982, 0.005, 95.1°)   slate #141413 → (0.191, 0.002, 106.6°)
 */

export type Variant = 'light' | 'dark';
export const VARIANTS: readonly Variant[] = ['light', 'dark'];

/** Warm neutrals: almost no chroma, but an olive-yellow hue (≈ 95°) is what makes them warm. */
export const NEUTRAL_HUE = 95;

/** "Chroma slightly reduced in the dark": saturated text on dark backgrounds vibrates. */
export const DARK_CHROMA_SCALE = 0.9;

export interface Hue {
  readonly h: number;
  /** Chroma in the light variant. The dark variant uses C × DARK_CHROMA_SCALE. */
  readonly C: number;
}

/**
 * Chromatic hues. Syntax uses five: clay, sage, teal, blue, plum (ochre was dropped in Phase 2:
 * at 4.5:1 on ivory it does not fit in sRGB at its chroma, and it collapsed onto clay under
 * deuteranopia). Amber and crimson serve status colors (warning, error) and the terminal.
 */
export const HUES = {
  clay: { h: 38.8, C: 0.131 },
  crimson: { h: 22, C: 0.15 },
  amber: { h: 75, C: 0.12 },
  /** Terracotta flavor: strings and numbers (an ochre brown). */
  ochre: { h: 80, C: 0.11 },
  /** Terracotta flavor: comments, the one cool note (slate grey). */
  slate: { h: 240, C: 0.02 },
  sage: { h: 127.1, C: 0.09 },
  teal: { h: 190, C: 0.075 },
  blue: { h: 249.3, C: 0.09 },
  plum: { h: 330, C: 0.09 },
} as const satisfies Record<string, Hue>;

export type HueName = keyof typeof HUES;

export function chromaFor(hue: Hue, variant: Variant): number {
  return variant === 'dark' ? hue.C * DARK_CHROMA_SCALE : hue.C;
}
