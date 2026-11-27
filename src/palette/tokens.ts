/**
 * Semantic tokens: the single source of truth of Saggar.
 *
 * A token is a SPECIFICATION, never a hex: a hue, a chroma, and a constraint — an explicit
 * lightness (surfaces), a contrast target and floor (text), a visibility target (tints), or a
 * place in the jointly optimized syntax group. Hex values exist only in the generated files.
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
  /** Non-text UI indicators: focus, cursor, icons, input borders (WCAG 1.4.11). */
  nonText: 3,
} as const;

export type HueRef = HueName | 'neutral';
/** Token names inside specs are plain strings (checked at resolve time) to keep types acyclic. */
export type TokenRef = string;

/**
 * Where a color is drawn: a surface, or a stack of translucent tints over a surface
 * (bottom → top). Contrast is checked against the composite of the whole stack, worst case
 * over rounding.
 */
export type Backdrop = TokenRef | readonly [TokenRef, ...TokenRef[]];

/** Explicit lightness. Backgrounds, decorative borders, exempt (disabled) text. */
export interface SurfaceSpec {
  readonly kind: 'surface';
  readonly hue: HueRef;
  readonly C: number;
  readonly L: PerVariant<number>;
  /** Why it has no contrast constraint, when it is used as text (WCAG exemptions). */
  readonly exempt?: string;
}

/** A color that must be read (or seen) against one or more backdrops. */
export interface TextSpec {
  readonly kind: 'text';
  readonly hue: HueRef;
  /** Defaults to the hue's chroma (neutral: 0.012). The dark variant scales it down. */
  readonly C?: number;
  readonly on: readonly Backdrop[];
  /** Contrast the solver aims for. */
  readonly target: PerVariant<number>;
  /** Hard floor on every backdrop. Never lowered silently. */
  readonly min: number;
  /** Keep this lightness if it already meets `min` everywhere. */
  readonly preferL?: PerVariant<number>;
}

/**
 * A translucent tint. Alpha is the smallest that makes it visible: ΔE_OK(composite, surface)
 * ≥ `visibility` in every listed vision. With `optimize`, hue/chroma/lightness are searched
 * too: light themes keep the composite as light as possible, dark themes as dark as possible
 * (but not below the surface) — visibility is paid in chroma, not in text contrast.
 */
export interface TintSpec {
  readonly kind: 'tint';
  readonly on: TokenRef;
  readonly visibility: PerVariant<number>;
  readonly maxAlpha: number;
  /** Fixed color source (a surface token)… */
  readonly color?: TokenRef;
  /** …or a hue range to optimize over, in degrees [from, to] (wrapping allowed). */
  readonly optimize?: PerVariant<readonly [number, number]>;
  /** 'all' = normal + protanopia + deuteranopia + tritanopia. */
  readonly visions: 'normal' | 'all';
  /** A disabled tint has alpha 0 (used where a border replaces it). */
  readonly enabled?: PerVariant<boolean>;
  /**
   * Optimize together with another tint (same surface): both stay visible, their composites stay
   * ΔE_OK ≥ deltaE apart in every vision, and the WORSE of the two objectives is optimized.
   * Optimizing them one after the other forces the second one to pay for the first.
   */
  readonly pairWith?: { readonly token: TokenRef; readonly deltaE: number };
  /** Upper bound on the composite's chroma (sobriety: visibility paid in luminance instead). */
  readonly maxCompositeChroma?: PerVariant<number>;
}

/**
 * A member of the syntax group. The group is solved jointly (maximin on ΔE_OK across visions)
 * inside the contrast range `SYNTAX.range`; `design` is where it starts and what ties are
 * broken towards.
 */
export interface SyntaxSpec {
  readonly kind: 'syntax';
  readonly hue: HueRef;
  readonly C: number;
  /** Design contrast on the worst backdrop. */
  readonly design: PerVariant<number>;
  /** Stay within ΔE_OK ≤ SYNTAX.anchorDeltaE of the design color (used for clay). */
  readonly anchored?: boolean;
  /** Upper bound on the chroma multiplier (clay: 1.0 — more is rust, not terracotta). */
  readonly maxChromaScale?: number;
  /** Lower bound on lightness, per variant (optional design constraint). */
  readonly minL?: PerVariant<number>;
  /** Must have the least contrast of the syntax group (comments). */
  readonly recessive?: boolean;
}

export type TokenSpec = SurfaceSpec | TextSpec | TintSpec | SyntaxSpec;

/** Everywhere code is drawn in the editor. */
export const CODE_ON = [
  'bg',
  'bg.raised',
  ['bg', 'line.highlight'],
  ['bg', 'selection'],
  ['bg', 'line.highlight', 'selection'],
  ['bg', 'find.match'],
  ['bg', 'diff.add'],
  ['bg', 'diff.remove'],
] as const satisfies readonly Backdrop[];
const UI_ON = ['bg', 'bg.sunken', 'bg.raised'] as const satisfies readonly Backdrop[];
const LIST_ON = [
  ...UI_ON,
  ['bg.sunken', 'list.active'],
  ['bg.sunken', 'list.hover'],
] as const satisfies readonly Backdrop[];

/** Global parameters of the syntax group. */
export const SYNTAX = {
  on: CODE_ON,
  min: THRESHOLD.text,
  /**
   * Allowed contrast on the WORST backdrop: [min, cap]. The light cap is tight on purpose
   * (Phase 2 decision): hierarchy is expressed with chroma and fontStyle, not by darkening.
   */
  // Light was [4.5, 5.0] (Phase 2). With Brettel's tritanopia and clay chroma ≤ 1.0×, no light
  // palette in that range meets the thresholds; 6.6 is the smallest cap that does (only the
  // strings go darker; see docs/math.md §11).
  range: { light: [4.5, 6.6], dark: [4.5, 7.5] } as const,
  /** Chroma multipliers the optimizer may use, around each token's design chroma. */
  chroma: [0.7, 0.85, 1, 1.15, 1.3] as const,
  /** Clay stays recognizably clay. */
  // Phase 2 checkpoint: 0.04 (0.02 leaves the light variant at 0.93 of the thresholds).
  anchorDeltaE: 0.04,
  /** Fixed colors that syntax must also be distinguishable from. */
  alsoDistinctFrom: ['fg'] as const,
} as const;

export const TOKENS = {
  // ── surfaces ────────────────────────────────────────────────────────────────
  bg: {
    kind: 'surface',
    hue: 'neutral',
    C: 0.005,
    // Dark: lifted one step above the reference slate (L 0.191), on purpose. The reference
    // becomes `bg.sunken` (sidebars, panels), so the editor sits one step above it and there is
    // still a darker plane to separate from without going to near-black. A softer editor ground
    // also lowers the fg/bg luminance ratio at the same fg (less glare/halation for long
    // sessions — a design convention, not a measured claim).
    L: { light: 0.982, dark: 0.215 },
  },
  'bg.sunken': { kind: 'surface', hue: 'neutral', C: 0.006, L: { light: 0.962, dark: 0.191 } },
  'bg.raised': { kind: 'surface', hue: 'neutral', C: 0.004, L: { light: 0.995, dark: 0.245 } },
  border: { kind: 'surface', hue: 'neutral', C: 0.008, L: { light: 0.905, dark: 0.3 } },
  /** Current-line border (light variant uses a border instead of a tint). */
  'line.border': { kind: 'surface', hue: 'neutral', C: 0.008, L: { light: 0.915, dark: 0.29 } },
  'fg.disabled': {
    kind: 'surface',
    hue: 'neutral',
    C: 0.01,
    L: { light: 0.7, dark: 0.48 },
    exempt: 'WCAG 1.4.3: text of inactive UI components has no contrast requirement',
  },
  /** Color sources for fixed tints (never drawn opaque). */
  'tint.neutral': { kind: 'surface', hue: 'neutral', C: 0.01, L: { light: 0.3, dark: 0.9 } },

  // ── tints ───────────────────────────────────────────────────────────────────
  'line.highlight': {
    kind: 'tint',
    color: 'tint.neutral',
    on: 'bg',
    visibility: 0.015,
    maxAlpha: 0x20,
    visions: 'all',
    enabled: { light: false, dark: true },
  },
  selection: {
    kind: 'tint',
    on: 'bg',
    visibility: 0.06,
    maxAlpha: 0x60,
    visions: 'all',
    // Light: warm "highlighter" (the free optimum is lime, 0.009 L better: docs/math.md §10).
    // Dark: a sober blue, at the knee of the Pareto curve (composite chroma → text floor):
    // C 0.04 costs +0.022 L of text floor against the saturated indigo optimum (C 0.136).
    optimize: { light: [40, 110], dark: [245, 255] },
    maxCompositeChroma: { light: Infinity, dark: 0.04 },
  },
  // Find matches: a light tint plus a clay border on the current match (clay = "where you are",
  // like the cursor). A strong tint made it the binding backdrop for all syntax in light.
  'find.match': {
    kind: 'tint',
    on: 'bg',
    visibility: 0.03,
    maxAlpha: 0x70,
    visions: 'all',
    optimize: { light: [300, 350], dark: [300, 350] },
  },
  'diff.add': {
    kind: 'tint',
    on: 'bg',
    visibility: 0.04,
    maxAlpha: 0x50,
    visions: 'all',
    // Not green: added = teal/blue side, removed = crimson/salmon. "Removed" must never look
    // like "added", for anyone: the pair is optimized jointly.
    optimize: { light: [160, 270], dark: [160, 270] },
    pairWith: { token: 'diff.remove', deltaE: 0.04 },
  },
  'diff.remove': {
    kind: 'tint',
    on: 'bg',
    visibility: 0.04,
    maxAlpha: 0x50,
    visions: 'all',
    optimize: { light: [0, 32], dark: [0, 32] },
  },
  'list.active': {
    kind: 'tint',
    color: 'tint.neutral',
    on: 'bg.sunken',
    visibility: 0.04,
    maxAlpha: 0x40,
    visions: 'all',
  },
  'list.hover': {
    kind: 'tint',
    color: 'tint.neutral',
    on: 'bg.sunken',
    visibility: 0.02,
    maxAlpha: 0x30,
    visions: 'all',
  },

  // ── text ────────────────────────────────────────────────────────────────────
  fg: {
    kind: 'text',
    hue: 'neutral',
    on: [...LIST_ON, ...CODE_ON],
    target: { light: 14, dark: 12 },
    min: THRESHOLD.primaryText,
  },
  /** Secondary text, also inside code (inlay hints, ghost text, line numbers). */
  'fg.muted': {
    kind: 'text',
    hue: 'neutral',
    on: [...LIST_ON, ...CODE_ON],
    target: 6,
    min: THRESHOLD.text,
  },
  /** De-emphasized but informative text (e.g. git-ignored files): exactly the AA floor. */
  'fg.subtle': { kind: 'text', hue: 'neutral', on: LIST_ON, target: 4.5, min: THRESHOLD.text },
  /** Input borders, checkboxes: boundaries needed to identify a control (WCAG 1.4.11). */
  'border.control': {
    kind: 'text',
    hue: 'neutral',
    on: UI_ON,
    target: THRESHOLD.nonText,
    min: THRESHOLD.nonText,
  },

  // ── clay is precious: cursor, focus, primary button, and 1–2 syntax roles ────
  accent: {
    kind: 'text',
    hue: 'clay',
    on: ['bg', 'bg.sunken'],
    target: THRESHOLD.nonText,
    min: THRESHOLD.nonText,
    preferL: 0.672,
  },
  focus: {
    kind: 'text',
    hue: 'clay',
    on: [...UI_ON, ['bg', 'line.highlight'], ['bg', 'selection']],
    target: THRESHOLD.nonText,
    min: THRESHOLD.nonText,
    preferL: 0.672,
  },
  'accent.fg': {
    kind: 'text',
    hue: 'clay',
    on: UI_ON,
    target: THRESHOLD.text,
    min: THRESHOLD.text,
    preferL: 0.672,
  },
  /** Text on the clay button: direction (dark or light) chosen by the solver. */
  'button.fg': {
    kind: 'text',
    hue: 'neutral',
    on: ['accent'],
    target: 6,
    min: THRESHOLD.text,
  },

  // ── status & decorations (UI text, 4.5:1 on every UI surface) ────────────────
  error: { kind: 'text', hue: 'crimson', on: LIST_ON, target: 5, min: THRESHOLD.text },
  warning: { kind: 'text', hue: 'amber', on: LIST_ON, target: 5, min: THRESHOLD.text },
  info: { kind: 'text', hue: 'blue', on: LIST_ON, target: 5, min: THRESHOLD.text },
  success: { kind: 'text', hue: 'sage', on: LIST_ON, target: 5, min: THRESHOLD.text },
  hint: { kind: 'text', hue: 'teal', on: LIST_ON, target: 5, min: THRESHOLD.text },
  special: { kind: 'text', hue: 'plum', on: LIST_ON, target: 5, min: THRESHOLD.text },

  // ── terminal ANSI (text on the panel surface) ──────────────────────────────
  'ansi.red': { kind: 'text', hue: 'crimson', on: ['bg.sunken'], target: 5, min: THRESHOLD.text },
  'ansi.green': { kind: 'text', hue: 'sage', on: ['bg.sunken'], target: 5, min: THRESHOLD.text },
  'ansi.yellow': { kind: 'text', hue: 'amber', on: ['bg.sunken'], target: 5, min: THRESHOLD.text },
  'ansi.blue': { kind: 'text', hue: 'blue', on: ['bg.sunken'], target: 5, min: THRESHOLD.text },
  'ansi.magenta': { kind: 'text', hue: 'plum', on: ['bg.sunken'], target: 5, min: THRESHOLD.text },
  'ansi.cyan': { kind: 'text', hue: 'teal', on: ['bg.sunken'], target: 5, min: THRESHOLD.text },
  'ansi.brightRed': {
    kind: 'text',
    hue: 'crimson',
    on: ['bg.sunken'],
    target: 8,
    min: THRESHOLD.text,
  },
  'ansi.brightGreen': {
    kind: 'text',
    hue: 'sage',
    on: ['bg.sunken'],
    target: 8,
    min: THRESHOLD.text,
  },
  'ansi.brightYellow': {
    kind: 'text',
    hue: 'amber',
    on: ['bg.sunken'],
    target: 8,
    min: THRESHOLD.text,
  },
  'ansi.brightBlue': {
    kind: 'text',
    hue: 'blue',
    on: ['bg.sunken'],
    target: 8,
    min: THRESHOLD.text,
  },
  'ansi.brightMagenta': {
    kind: 'text',
    hue: 'plum',
    on: ['bg.sunken'],
    target: 8,
    min: THRESHOLD.text,
  },
  'ansi.brightCyan': {
    kind: 'text',
    hue: 'teal',
    on: ['bg.sunken'],
    target: 8,
    min: THRESHOLD.text,
  },

  // ── syntax group (5 hues + neutral comment), solved jointly ──────────────────
  'syntax.comment': {
    kind: 'syntax',
    hue: 'neutral',
    C: 0.02,
    design: 4.5,
    // The comment is always the most recessive syntax color (least contrast). Without this rule
    // the optimizer separated colors by darkening the comment below the code.
    recessive: true,
  },
  'syntax.clay': {
    kind: 'syntax',
    hue: 'clay',
    C: 0.131,
    design: { light: 4.75, dark: 5.2 },
    anchored: true,
    maxChromaScale: 1,
  },
  'syntax.sage': { kind: 'syntax', hue: 'sage', C: 0.09, design: { light: 4.75, dark: 5.8 } },
  'syntax.plum': { kind: 'syntax', hue: 'plum', C: 0.09, design: { light: 4.75, dark: 6.0 } },
  'syntax.blue': { kind: 'syntax', hue: 'blue', C: 0.09, design: { light: 4.75, dark: 7.0 } },
} as const satisfies Record<string, TokenSpec>;

export type TokenName = keyof typeof TOKENS;
export const TOKEN_NAMES = Object.keys(TOKENS) as TokenName[];
export const SYNTAX_TOKENS = TOKEN_NAMES.filter((n) => TOKENS[n].kind === 'syntax');
