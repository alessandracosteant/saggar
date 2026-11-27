/**
 * Palette flavors. A flavor overrides some token specifications (surfaces, neutral hue, syntax
 * members) on top of src/palette/tokens.ts; everything else — thresholds, tints, the engine —
 * is shared, so every flavor passes the same gates.
 */
import { NEUTRAL_HUE } from './hues.ts';
import type { TokenName, TokenSpec } from './tokens.ts';

export interface Flavor {
  readonly id: 'saggar' | 'terracotta';
  /** Hue of every "neutral" surface and text color. */
  readonly neutralHue: number;
  readonly overrides: Partial<Record<TokenName, TokenSpec>>;
  /** Syntax tokens that take no part in this flavor's syntax group. */
  readonly exclude: readonly TokenName[];
}

export const FLAVORS: Readonly<Record<Flavor['id'], Flavor>> = {
  saggar: {
    id: 'saggar',
    neutralHue: NEUTRAL_HUE,
    overrides: {},
    exclude: [],
  },

  /**
   * Terracotta: warmer, browner surfaces and an almost all-warm syntax — clay and an ochre
   * brown — with one cool note: slate-grey comments. That cool note is what makes an all-warm
   * palette distinguishable: with only warm hues (clay, rust, brown, amber) every candidate
   * failed (light 0.67–0.98 of the thresholds); clay + ochre + slate comment passes with margin
   * (see docs/math.md §15).
   */
  terracotta: {
    id: 'terracotta',
    neutralHue: 72, // brown-leaning neutrals: parchment by day, umber slate by night
    overrides: {
      bg: { kind: 'surface', hue: 'neutral', C: 0.014, L: { light: 0.978, dark: 0.21 } },
      'bg.sunken': { kind: 'surface', hue: 'neutral', C: 0.017, L: { light: 0.957, dark: 0.186 } },
      'bg.raised': { kind: 'surface', hue: 'neutral', C: 0.012, L: { light: 0.992, dark: 0.24 } },
      border: { kind: 'surface', hue: 'neutral', C: 0.02, L: { light: 0.895, dark: 0.3 } },
      'line.border': { kind: 'surface', hue: 'neutral', C: 0.02, L: { light: 0.908, dark: 0.29 } },
      'tint.neutral': { kind: 'surface', hue: 'neutral', C: 0.018, L: { light: 0.3, dark: 0.9 } },
      'syntax.comment': {
        kind: 'syntax',
        hue: 'slate',
        C: 0.02,
        design: 4.5,
        recessive: true,
      },
      'syntax.sage': {
        kind: 'syntax',
        hue: 'ochre',
        C: 0.11,
        design: { light: 4.75, dark: 5.8 },
      },
    },
    // Slot names are Saggar's: here `syntax.sage` holds the ochre (strings, numbers).
    exclude: ['syntax.plum', 'syntax.blue'],
  },
};
