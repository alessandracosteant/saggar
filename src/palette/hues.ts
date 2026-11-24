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
 * Chromatic hues. The syntax budget is at most 6 of these; status colors reuse them where
 * possible. Values other than the three references are provisional (Phase 2 tunes them).
 */
export const HUES = {
  clay: { h: 38.8, C: 0.131 },
  crimson: { h: 22, C: 0.15 },
  ochre: { h: 75, C: 0.12 },
  sage: { h: 127.1, C: 0.09 },
  teal: { h: 190, C: 0.075 },
  blue: { h: 249.3, C: 0.09 },
  plum: { h: 330, C: 0.09 },
} as const satisfies Record<string, Hue>;

export type HueName = keyof typeof HUES;

export function chromaFor(hue: Hue, variant: Variant): number {
  return variant === 'dark' ? hue.C * DARK_CHROMA_SCALE : hue.C;
}

/** Background lightness per variant (provisional; Phase 2 may tune the dark one). */
export const BACKGROUND = {
  light: { L: 0.982, C: 0.005, h: NEUTRAL_HUE }, // ivory
  dark: { L: 0.215, C: 0.0045, h: NEUTRAL_HUE }, // slate, lifted from 0.191 to reduce halation
} as const;
