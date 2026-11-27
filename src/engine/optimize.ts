/**
 * Two small, deterministic optimizers.
 *
 * - optimizeTint: choose hue, chroma, lightness and alpha of a translucent tint so that it is
 *   visible (ΔE_OK ≥ threshold against the surface, in every simulated vision, worst case over
 *   rounding) while costing as little luminance as possible.
 * - maximin: choose one option per item so that the smallest pairwise score is as large as
 *   possible; ties are broken by distance from the design, then by option order.
 *
 * Both are plain exhaustive / coordinate searches over finite grids: no randomness, so the
 * build is reproducible and every result can be explained by the report.
 */
import { composite } from './alpha.ts';
import { relativeLuminance } from './contrast.ts';
import { simulateLinear, type Deficiency } from './cvd.ts';
import { deltaEOK } from './difference.ts';
import { gamutMap, maxChroma } from './gamut.ts';
import { hexToOklch, linearToOklab, oklchToLinear } from './oklab.ts';
import { bytesToSrgb, floorCeilCandidates, fromLinear, parseHex, toHex, toLinear } from './srgb.ts';
import type { Oklab, Oklch, Srgb } from './types.ts';

export type Vision = 'normal' | Deficiency;

/** OKLab of an encoded sRGB color as seen with a given vision. */
export function seenAs(srgb: Srgb, vision: Vision): Oklab {
  const lin = toLinear(srgb);
  return linearToOklab(vision === 'normal' ? lin : simulateLinear(lin, vision));
}

// ── tint optimization ─────────────────────────────────────────────────────────

export interface TintSearch {
  /** Opaque surface under the tint. */
  readonly base: string;
  /** Minimum ΔE_OK between composite and base, in every vision. */
  readonly deltaE: number;
  readonly visions: readonly Vision[];
  /** 'maxY': lightest composite (light themes); 'minY': darkest composite not below the base. */
  readonly objective: 'maxY' | 'minY';
  readonly maxAlpha: number;
  /** Restrict hues (degrees). Defaults to the full circle. */
  readonly hues?: readonly number[];
  /**
   * Composites this tint must stay distinct from (ΔE_OK ≥ deltaE in every vision, worst case
   * over rounding) — e.g. "removed" must not look like "added".
   */
  readonly avoid?: readonly { readonly composite: string; readonly deltaE: number }[];
  /** Upper bound on the composite's OKLCH chroma (a sober tint: visibility paid in luminance). */
  readonly maxCompositeChroma?: number;
}

export interface TintResult {
  readonly tint: Oklch;
  readonly tintHex: string;
  readonly alpha: number;
  /** Composite as displayed (nearest rounding). */
  readonly compositeHex: string;
  /** Worst-case luminance of the composite (the one that limits text contrast). */
  readonly compositeY: number;
  /** Worst-case ΔE_OK over visions and roundings, and which vision sets it. */
  readonly deltaE: number;
  readonly limitingVision: Vision;
}

/** Worst-case ΔE (over roundings and visions) between composite at alpha k and the base. */
function worstDeltaE(
  tintRgb: Srgb,
  k: number,
  baseRgb: Srgb,
  s: TintSearch,
  baseSeen: Oklab[],
): { worst: number; limiting: Vision; cands: Srgb[]; mixed: Srgb } {
  const mixed = composite(tintRgb, k / 255, baseRgb);
  const cands = floorCeilCandidates(mixed).map(bytesToSrgb);
  let worst = Infinity;
  let limiting: Vision = 'normal';
  for (const c of cands) {
    s.visions.forEach((v, i) => {
      const d = deltaEOK(seenAs(c, v), baseSeen[i]!);
      if (d < worst) {
        worst = d;
        limiting = v;
      }
    });
  }
  return { worst, limiting, cands, mixed };
}

/**
 * Smallest alpha k ≤ maxAlpha whose composite reaches the visibility target (worst case over
 * roundings and visions). Exact linear scan: ΔE is NOT monotone in alpha in general — Brettel's
 * two-half-plane tritan projection breaks it (e.g. #CE0200 on #1A1917: visible at 44, not at
 * 45–46, visible again at 47), so a binary search would return a non-minimal alpha.
 * Fast in practice: a failing alpha is rejected at the first (vision, rounding) that fails, and
 * the vision that failed last is tried first.
 */
export function minVisibleAlpha(
  tintHex: string,
  base: string,
  deltaE: number,
  visions: readonly Vision[],
  maxAlpha: number,
): number {
  const baseRgb = parseHex(base);
  const baseSeen = visions.map((v) => seenAs(baseRgb, v));
  const tintRgb = parseHex(tintHex);
  const order = visions.map((_, i) => i);
  const ok = (k: number): boolean => {
    const cands = floorCeilCandidates(composite(tintRgb, k / 255, baseRgb)).map(bytesToSrgb);
    for (let o = 0; o < order.length; o++) {
      const i = order[o]!;
      for (const c of cands) {
        if (deltaEOK(seenAs(c, visions[i]!), baseSeen[i]!) < deltaE) {
          if (o > 0) order.unshift(...order.splice(o, 1)); // try this vision first next time
          return false;
        }
      }
    }
    return true;
  };
  for (let k = 1; k <= maxAlpha; k++) if (ok(k)) return k;
  return -1;
}

function evaluateTint(
  tint: Oklch,
  s: TintSearch,
  baseRgb: Srgb,
  baseSeen: Oklab[],
): TintResult | undefined {
  const tintHex = toHex(fromLinear(oklchToLinear(gamutMap(tint))));
  const tintRgb = parseHex(tintHex);
  const yBase = relativeLuminance(baseRgb);
  let k = minVisibleAlpha(tintHex, toHex(baseRgb), s.deltaE, s.visions, s.maxAlpha);
  if (k < 0) return undefined;
  // Distinctness from other composites: raise alpha until satisfied (or give up).
  const avoidSeen = (s.avoid ?? []).map((a) => ({
    deltaE: a.deltaE,
    seen: s.visions.map((v) => seenAs(parseHex(a.composite), v)),
  }));
  const distinct = (alpha: number): boolean => {
    const cands = floorCeilCandidates(composite(tintRgb, alpha / 255, baseRgb)).map(bytesToSrgb);
    return avoidSeen.every((a) =>
      cands.every((c) => s.visions.every((v, i) => deltaEOK(seenAs(c, v), a.seen[i]!) >= a.deltaE)),
    );
  };
  while (avoidSeen.length && !distinct(k)) if (++k > s.maxAlpha) return undefined;
  const { worst, limiting, cands, mixed } = worstDeltaE(tintRgb, k, baseRgb, s, baseSeen);
  if (s.maxCompositeChroma !== undefined && hexToOklch(toHex(mixed)).C > s.maxCompositeChroma) {
    return undefined;
  }
  const ys = cands.map(relativeLuminance);
  // The text-limiting luminance: for dark text (maxY) the darkest rounding, for light text
  // (minY) the lightest one.
  const compositeY = s.objective === 'maxY' ? Math.min(...ys) : Math.max(...ys);
  if (s.objective === 'minY' && Math.min(...ys) < yBase) return undefined;
  return {
    tint,
    tintHex,
    alpha: k,
    compositeHex: toHex(mixed),
    compositeY,
    deltaE: worst,
    limitingVision: limiting,
  };
}

const better = (
  a: TintResult,
  b: TintResult | undefined,
  objective: TintSearch['objective'],
): boolean => {
  if (!b) return true;
  const d = objective === 'maxY' ? a.compositeY - b.compositeY : b.compositeY - a.compositeY;
  if (Math.abs(d) > 1e-12) return d > 0;
  if (a.alpha !== b.alpha) return a.alpha < b.alpha; // less opaque hides fewer decorations
  return a.tintHex < b.tintHex; // deterministic
};

/** Coarse grid over (h, L, C fraction of the gamut maximum), then a local refinement. */
export function optimizeTint(s: TintSearch): TintResult {
  const baseRgb = parseHex(s.base);
  const baseSeen = s.visions.map((v) => seenAs(baseRgb, v));
  const hues = s.hues ?? Array.from({ length: 72 }, (_, i) => i * 5);
  let best: TintResult | undefined;
  const consider = (t: Oklch): void => {
    const r = evaluateTint(t, s, baseRgb, baseSeen);
    if (r && better(r, best, s.objective)) best = r;
  };
  for (const h of hues)
    for (let L = 0.3; L <= 0.951; L += 0.05)
      for (const f of [1, 0.7, 0.4, 0.25, 0.15, 0.08]) consider({ L, C: maxChroma(L, h) * f, h });
  if (!best)
    throw new Error(`No tint reaches ΔE ${s.deltaE} on ${s.base} within alpha ${s.maxAlpha}`);
  // Refinement around the coarse optimum, never leaving the requested hue range.
  const c = best.tint;
  const cf = c.C / Math.max(maxChroma(c.L, c.h), 1e-9);
  const lo = s.hues ? Math.min(...s.hues) : -Infinity;
  const hi = s.hues ? Math.max(...s.hues) : Infinity;
  for (let dh = -6; dh <= 6; dh += 1)
    for (let dL = -0.05; dL <= 0.0501; dL += 0.01)
      for (let df = -0.15; df <= 0.1501; df += 0.05) {
        if (c.h + dh < lo || c.h + dh > hi) continue;
        const h = (c.h + dh + 360) % 360;
        const L = Math.min(0.99, Math.max(0.05, c.L + dL));
        const f = Math.min(1, Math.max(0.05, cf + df));
        consider({ L, C: maxChroma(L, h) * f, h });
      }
  return best;
}

// ── maximin ───────────────────────────────────────────────────────────────────

export interface MaximinItem<T> {
  readonly id: string;
  /** Non-empty list of options. */
  readonly options: readonly T[];
  /** Index of the design option (starting point). */
  readonly design: number;
  /** Distance of an option from the design (≥ 0), used only to break ties. */
  readonly cost: (option: T) => number;
}

export interface PairScore {
  readonly value: number;
  /** What sets this score, e.g. "deuteranopia". */
  readonly label: string;
}

export interface MaximinResult<T> {
  readonly choice: readonly T[];
  readonly min: number;
  /** The active constraint: which pair (and label) sets the minimum. */
  readonly active: { readonly a: string; readonly b: string; readonly label: string };
  readonly passes: number;
}

const EPS = 1e-9;

/**
 * Coordinate ascent on the lexicographic objective (maximize min pair score, then minimize
 * total cost, then prefer lower option indices), plus a joint move on the active pair
 * whenever single moves stall. Deterministic for a given input.
 */
export function maximin<T>(
  items: readonly MaximinItem<T>[],
  score: (a: T, b: T) => PairScore,
  maxPasses = 50,
): MaximinResult<T> {
  // Deterministic restarts: coordinate ascent finds local optima, so start from the design and
  // from a few systematic corners (every item at its first / last / middle option), and keep
  // the lexicographically best result.
  const starts: number[][] = [
    items.map((it) => it.design),
    items.map(() => 0),
    items.map((it) => it.options.length - 1),
    items.map((it) => Math.floor((it.options.length - 1) / 2)),
  ];
  let best: (MaximinResult<T> & { cost: number }) | undefined;
  for (const s of starts) {
    const r = ascend(items, score, s, maxPasses);
    if (
      !best ||
      r.min > best.min + EPS ||
      (Math.abs(r.min - best.min) <= EPS && r.cost < best.cost - EPS)
    ) {
      best = r;
    }
  }
  const { choice, min, active, passes } = best!;
  return { choice, min, active, passes };
}

function ascend<T>(
  items: readonly MaximinItem<T>[],
  score: (a: T, b: T) => PairScore,
  start: readonly number[],
  maxPasses: number,
): MaximinResult<T> & { cost: number } {
  const n = items.length;
  const idx = [...start];
  const pair = (i: number, j: number, oi = idx[i]!, oj = idx[j]!): PairScore =>
    score(items[i]!.options[oi]!, items[j]!.options[oj]!);

  const evaluate = (): { min: number; cost: number; a: number; b: number; label: string } => {
    let min = Infinity;
    let a = 0;
    let b = 1;
    let label = '';
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const s = pair(i, j);
        if (s.value < min - EPS) {
          min = s.value;
          a = i;
          b = j;
          label = s.label;
        }
      }
    const cost = items.reduce((acc, it, i) => acc + it.cost(it.options[idx[i]!]!), 0);
    return { min, cost, a, b, label };
  };
  const isBetter = (x: { min: number; cost: number }, y: { min: number; cost: number }): boolean =>
    x.min > y.min + EPS || (Math.abs(x.min - y.min) <= EPS && x.cost < y.cost - EPS);

  let current = evaluate();
  let passes = 0;
  for (; passes < maxPasses; passes++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      const keep = idx[i]!;
      let bestOpt = keep;
      let bestVal = current;
      for (let o = 0; o < items[i]!.options.length; o++) {
        if (o === keep) continue;
        idx[i] = o;
        const v = evaluate();
        if (isBetter(v, bestVal)) {
          bestVal = v;
          bestOpt = o;
        }
      }
      idx[i] = bestOpt;
      if (bestOpt !== keep) {
        current = bestVal;
        changed = true;
      }
    }
    if (!changed) {
      // Joint move on the active pair.
      const { a, b } = current;
      const ka = idx[a]!;
      const kb = idx[b]!;
      let best = { oa: ka, ob: kb, val: current };
      for (let oa = 0; oa < items[a]!.options.length; oa++)
        for (let ob = 0; ob < items[b]!.options.length; ob++) {
          idx[a] = oa;
          idx[b] = ob;
          const v = evaluate();
          if (isBetter(v, best.val)) best = { oa, ob, val: v };
        }
      idx[a] = best.oa;
      idx[b] = best.ob;
      if (best.oa === ka && best.ob === kb) break;
      current = best.val;
    }
  }
  return {
    choice: idx.map((o, i) => items[i]!.options[o]!),
    min: current.min,
    active: { a: items[current.a]!.id, b: items[current.b]!.id, label: current.label },
    passes,
    cost: current.cost,
  };
}
