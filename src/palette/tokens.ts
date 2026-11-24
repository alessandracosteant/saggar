/**
 * Semantic tokens: the single source of truth of Saggar.
 *
 * A token is a SPECIFICATION, never a hex: a hue, a chroma, and either an explicit lightness
 * (surfaces), a contrast constraint (anything that must be read), or a visibility constraint
 * (translucent tints). Hex values exist only in the generated files under themes/.
 */
import type { HueName, Variant } from './hues.ts';

export type PerVariant<T> = T | { readonly light: T; readonly dark: T };

export function pick<T>(v: PerVariant<T>, variant: Variant): T {
  return typeof v === 'object' && v !== null && 'light' in v && 'dark' in v ? v[variant] : (v as T);
}

/** WCAG 2.x thresholds used by the project (see docs/math.md). */
export const THRESHOLD = {
  /** Main text (WCAG 1.4.6, AAA). */
  primaryText: 7,
  /** Syntax (comments included) and secondary text (WCAG 1.4.3, AA). */
  text: 4.5,
  /** Non-text UI indicators: focus, cursor, icons (WCAG 1.4.11). */
  nonText: 3,
} as const;

export type HueRef = HueName | 'neutral';

/** Explicit lightness. Used for backgrounds and decorative borders. */
export interface SurfaceSpec {
  readonly kind: 'surface';
  readonly hue: HueRef;
  readonly C: number;
  readonly L: PerVariant<number>;
}

/**
 * Where a text color is drawn: a surface, or a stack of translucent tints over a surface
 * (bottom → top), e.g. ['bg', 'line.highlight', 'selection'] = a selected word on the
 * cursor line. Contrast is checked against the composite of the whole stack.
 */
export type Backdrop = TokenRef | readonly [TokenRef, ...TokenRef[]];

/** Token names inside specs are plain strings (checked at resolve time) to keep types acyclic. */
export type TokenRef = string;

/** A color that must be read (or seen) against one or more backdrops. */
export interface TextSpec {
  readonly kind: 'text';
  readonly hue: HueRef;
  /** Defaults to the hue's chroma (neutral: 0.012). The dark variant scales it down. */
  readonly C?: number;
  /** Every backdrop the color appears on. The least favourable one decides. */
  readonly on: readonly Backdrop[];
  /** Contrast the solver aims for (this is how the lightness hierarchy is expressed). */
  readonly target: PerVariant<number>;
  /** Hard floor, checked on the final hex against every backdrop. Never lowered silently. */
  readonly min: number;
  /**
   * Keep this lightness if it already meets `min` everywhere (e.g. the reference clay,
   * L 0.672, already passes on the dark background and should not be pushed to the target).
   */
  readonly preferL?: PerVariant<number>;
}

/**
 * A translucent tint (selection, current line). Its alpha is the SMALLEST that makes it
 * visible, i.e. ΔE_OK(composite, surface) ≥ `visibility`. Text that appears on it lists it
 * in its backdrops and adapts — so the tint never has to be faded to protect the text.
 */
export interface TintSpec {
  readonly kind: 'tint';
  /** Token whose color is used for the tint. */
  readonly color: TokenRef;
  /** Surface the visibility is measured on. */
  readonly on: TokenRef;
  readonly visibility: PerVariant<number>;
  /** Guard rail (alpha byte) so a tint never becomes a block of color. */
  readonly maxAlpha: number;
}

export type TokenSpec = SurfaceSpec | TextSpec | TintSpec;

/** Everywhere code is drawn in the editor (Phase 2 adds find matches, peek views, …). */
const CODE_ON = [
  'bg',
  'bg.raised',
  ['bg', 'line.highlight'],
  ['bg', 'selection'],
  ['bg', 'line.highlight', 'selection'],
] as const satisfies readonly Backdrop[];
const UI_TEXT_ON = ['bg', 'bg.sunken', 'bg.raised'] as const satisfies readonly Backdrop[];

/**
 * Syntax targets are provisional (Phase 2 assigns roles and tunes them). They are spread
 * between 4.5 and ~7 so that tokens differ in lightness too, not only in hue: lightness is
 * the channel that survives every color vision deficiency.
 */
export const TOKENS = {
  // ── surfaces ────────────────────────────────────────────────────────────────
  bg: { kind: 'surface', hue: 'neutral', C: 0.005, L: { light: 0.982, dark: 0.215 } },
  'bg.sunken': { kind: 'surface', hue: 'neutral', C: 0.006, L: { light: 0.962, dark: 0.19 } },
  'bg.raised': { kind: 'surface', hue: 'neutral', C: 0.004, L: { light: 0.995, dark: 0.245 } },
  border: { kind: 'surface', hue: 'neutral', C: 0.008, L: { light: 0.905, dark: 0.3 } },
  /** Pure color sources for tints (never drawn opaque). */
  'tint.neutral': { kind: 'surface', hue: 'neutral', C: 0.01, L: { light: 0.3, dark: 0.9 } },
  'tint.blue': { kind: 'surface', hue: 'blue', C: 0.09, L: { light: 0.6, dark: 0.7 } },

  // ── tints ───────────────────────────────────────────────────────────────────
  'line.highlight': {
    kind: 'tint',
    color: 'tint.neutral',
    on: 'bg',
    visibility: 0.015,
    maxAlpha: 0x20,
  },
  selection: {
    kind: 'tint',
    color: 'tint.blue',
    on: 'bg',
    visibility: 0.06,
    maxAlpha: 0x60,
  },

  // ── text ────────────────────────────────────────────────────────────────────
  fg: {
    kind: 'text',
    hue: 'neutral',
    on: [...UI_TEXT_ON, ...CODE_ON],
    target: { light: 14, dark: 12 },
    min: THRESHOLD.primaryText,
  },
  'fg.muted': { kind: 'text', hue: 'neutral', on: UI_TEXT_ON, target: 6, min: THRESHOLD.text },

  // ── accent: clay is precious (cursor, focus, and 1–2 semantic roles) ─────────
  accent: {
    kind: 'text',
    hue: 'clay',
    on: ['bg'],
    target: THRESHOLD.nonText,
    min: THRESHOLD.nonText,
    preferL: 0.672,
  },
  focus: {
    kind: 'text',
    hue: 'clay',
    on: [...UI_TEXT_ON, ['bg', 'line.highlight']],
    target: THRESHOLD.nonText,
    min: THRESHOLD.nonText,
    preferL: 0.672,
  },
  'accent.fg': {
    kind: 'text',
    hue: 'clay',
    on: UI_TEXT_ON,
    target: THRESHOLD.text,
    min: THRESHOLD.text,
    preferL: 0.672,
  },

  // ── status ──────────────────────────────────────────────────────────────────
  error: { kind: 'text', hue: 'crimson', on: UI_TEXT_ON, target: 5, min: THRESHOLD.text },
  warning: { kind: 'text', hue: 'ochre', on: UI_TEXT_ON, target: 5, min: THRESHOLD.text },
  info: { kind: 'text', hue: 'blue', on: UI_TEXT_ON, target: 5, min: THRESHOLD.text },
  success: { kind: 'text', hue: 'sage', on: UI_TEXT_ON, target: 5, min: THRESHOLD.text },

  // ── syntax (≤ 6 hues + neutral comment) ─────────────────────────────────────
  'syntax.comment': {
    kind: 'text',
    hue: 'neutral',
    C: 0.02,
    on: CODE_ON,
    target: THRESHOLD.text,
    min: THRESHOLD.text,
  },
  'syntax.ochre': { kind: 'text', hue: 'ochre', on: CODE_ON, target: 4.6, min: THRESHOLD.text },
  'syntax.clay': { kind: 'text', hue: 'clay', on: CODE_ON, target: 5, min: THRESHOLD.text },
  'syntax.sage': { kind: 'text', hue: 'sage', on: CODE_ON, target: 5.6, min: THRESHOLD.text },
  'syntax.plum': { kind: 'text', hue: 'plum', on: CODE_ON, target: 6.2, min: THRESHOLD.text },
  'syntax.teal': { kind: 'text', hue: 'teal', on: CODE_ON, target: 6.8, min: THRESHOLD.text },
  'syntax.blue': { kind: 'text', hue: 'blue', on: CODE_ON, target: 7.4, min: THRESHOLD.text },
} as const satisfies Record<string, TokenSpec>;

export type TokenName = keyof typeof TOKENS;
export const TOKEN_NAMES = Object.keys(TOKENS) as TokenName[];
export const SYNTAX_TOKENS = TOKEN_NAMES.filter((n) => n.startsWith('syntax.'));
