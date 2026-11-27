/**
 * Turns token specifications into concrete colors for one variant.
 * Every decision is made by the engine; nothing here picks a hex by hand.
 */
import {
  bytesToHex,
  compositeStack,
  deltaEOK,
  deltaEOKHex,
  directionAgainst,
  directionalContrast,
  floorCeilCandidates,
  gamutMap,
  hexToOklch,
  InfeasibleError,
  L_FLOOR,
  maximin,
  minAlphaForVisibility,
  optimizeTint,
  parseHex,
  quantize,
  relativeLuminance,
  seenAs,
  solveLightness,
  toHex,
  withAlpha,
  type Direction,
  type Layer,
  type Oklab,
  type Oklch,
  type TintResult,
  type Vision,
} from '../engine/index.ts';
import { MIN_DELTA_E, VISIONS } from './distinguish.ts';
import { FLAVORS, type Flavor } from './flavors.ts';
import { DARK_CHROMA_SCALE, HUES, chromaFor, type Variant } from './hues.ts';
import {
  pick,
  SYNTAX,
  TOKEN_NAMES,
  TOKENS,
  type Backdrop,
  type HueRef,
  type SurfaceSpec,
  type SyntaxSpec,
  type TextSpec,
  type TintSpec,
  type TokenName,
  type TokenSpec,
} from './tokens.ts';

const NEUTRAL_TEXT_CHROMA = 0.012;
/** Retry step of the quantization rule (OKLCH lightness units). */
const QUANTIZE_STEP = 0.001;
export const ALL_VISIONS: readonly Vision[] = VISIONS;

export interface ContrastCheck {
  /** Backdrop label, e.g. "bg" or "bg+line.highlight+selection". */
  readonly against: string;
  /** Worst case over every rounding of the composite. */
  readonly contrast: number;
  readonly min: number;
  readonly pass: boolean;
}

export interface ResolvedToken {
  readonly name: TokenName;
  readonly kind: TokenSpec['kind'];
  /** `#rrggbb`, or `#rrggbbaa` for tints. */
  readonly hex: string;
  /** Requested color after gamut mapping (where applicable). */
  readonly ideal?: Oklch;
  /** What the opaque part of the hex actually is. */
  readonly actual: Oklch;
  readonly requestedC?: number;
  readonly checks: readonly ContrastCheck[];
  /** Tints: alpha byte, ΔE_OK achieved (worst vision) and the composite on its surface. */
  readonly alpha?: number;
  readonly visibility?: number;
  readonly composite?: string;
  readonly how: string;
}

export interface SyntaxReport {
  readonly minRatio: number;
  readonly active: { readonly a: string; readonly b: string; readonly vision: string };
  readonly range: readonly [number, number];
  readonly passes: number;
}

export interface Palette {
  readonly variant: Variant;
  readonly tokens: Readonly<Record<TokenName, ResolvedToken>>;
  readonly syntax: SyntaxReport;
}

const isTokenName = (n: string): n is TokenName => n in TOKENS;
function assertToken(n: string, from: string): TokenName {
  if (!isTokenName(n)) throw new Error(`${from}: unknown token "${n}"`);
  return n;
}

const hueOfIn = (neutralHue: number, ref: HueRef): number =>
  ref === 'neutral' ? neutralHue : HUES[ref].h;

function chromaOf(ref: HueRef, explicit: number | undefined, variant: Variant): number {
  const scale = variant === 'dark' ? DARK_CHROMA_SCALE : 1;
  if (explicit !== undefined) return explicit * scale;
  if (ref === 'neutral') return NEUTRAL_TEXT_CHROMA * scale;
  return chromaFor(HUES[ref], variant);
}

interface ResolvedBackdrop {
  readonly label: string;
  readonly hex: string;
  readonly candidates: readonly string[];
}

export interface ResolveOptions {
  /** Override the light/dark syntax contrast range (used by the frontier report). */
  readonly syntaxRange?: readonly [number, number];
  /** Override whether the current-line tint is used (else its spec decides). */
  readonly lineTint?: boolean;
  /** Syntax tokens left out of the joint optimization (a direction's choice). */
  readonly exclude?: readonly TokenName[];
  /** Clay anchor tolerance (ΔE_OK); defaults to SYNTAX.anchorDeltaE. */
  readonly anchorDeltaE?: number;
  /** Palette flavor (src/palette/flavors.ts); defaults to 'saggar'. */
  readonly flavor?: Flavor['id'];
}

const cache = new Map<string, Palette>();

export function resolvePalette(variant: Variant, opts: ResolveOptions = {}): Palette {
  const key = JSON.stringify([variant, opts]);
  const hit = cache.get(key);
  if (hit) return hit;
  const p = resolveUncached(variant, opts);
  cache.set(key, p);
  return p;
}

function resolveUncached(variant: Variant, opts: ResolveOptions): Palette {
  const flavor = FLAVORS[opts.flavor ?? 'saggar'];
  /** Token specifications of this flavor. */
  const T: Readonly<Record<TokenName, TokenSpec>> = { ...TOKENS, ...flavor.overrides };
  const hueOf = (ref: HueRef): number => hueOfIn(flavor.neutralHue, ref);
  const syntaxTokens = TOKEN_NAMES.filter((n) => T[n].kind === 'syntax');
  const done = new Map<TokenName, ResolvedToken>();
  const visiting = new Set<TokenName>();
  let syntaxReport: SyntaxReport | undefined;

  const get = (name: TokenName): ResolvedToken => {
    const hit = done.get(name);
    if (hit) return hit;
    if (visiting.has(name)) throw new Error(`Cycle in token graph at ${name}`);
    visiting.add(name);
    const spec = T[name];
    if (spec.kind === 'syntax') {
      solveSyntaxGroup();
    } else {
      done.set(
        name,
        spec.kind === 'surface'
          ? surface(name, spec)
          : spec.kind === 'tint'
            ? tint(name, spec)
            : text(name, spec),
      );
    }
    visiting.delete(name);
    return done.get(name)!;
  };

  const backdrop = (b: Backdrop, from: string): ResolvedBackdrop => {
    const [first, ...rest] = typeof b === 'string' ? [b] : b;
    const base = get(assertToken(first, from));
    if (base.kind === 'tint') throw new Error(`${from}: backdrop must start with an opaque color`);
    const layers: Layer[] = rest.map((n) => {
      const t = get(assertToken(n, from));
      if (t.kind !== 'tint' || t.alpha === undefined)
        throw new Error(`${from}: "${n}" is not a tint`);
      return { hex: t.hex.slice(0, 7), alphaByte: t.alpha };
    });
    const label = [first, ...rest].join('+');
    const live = layers.filter((l) => l.alphaByte > 0);
    if (live.length === 0) return { label, hex: base.hex, candidates: [base.hex] };
    const mixed = compositeStack(base.hex, live);
    return { label, hex: toHex(mixed), candidates: floorCeilCandidates(mixed).map(bytesToHex) };
  };

  const surface = (name: TokenName, spec: SurfaceSpec): ResolvedToken => {
    const ideal = gamutMap({
      L: pick(spec.L, variant),
      C: variant === 'dark' ? spec.C * DARK_CHROMA_SCALE : spec.C,
      h: hueOf(spec.hue),
    });
    const q = quantize(ideal, { accept: () => true, step: 0, maxSteps: 0 });
    return {
      name,
      kind: 'surface',
      hex: q.hex,
      ideal,
      actual: hexToOklch(q.hex),
      checks: [],
      how: spec.exempt ? `explicit L (exempt: ${spec.exempt})` : 'explicit L',
    };
  };

  /** Results computed for the partner of a jointly optimized tint pair. */
  const pairResults = new Map<TokenName, ResolvedToken>();

  const tint = (name: TokenName, spec: TintSpec): ResolvedToken => {
    // The partner of a pair is solved together with its leader.
    const leader = TOKEN_NAMES.find((n) => {
      const s = T[n];
      return s.kind === 'tint' && s.pairWith?.token === name;
    });
    if (leader) {
      get(leader);
      return pairResults.get(name)!;
    }
    const base = get(assertToken(spec.on, name));
    const enabled =
      name === 'line.highlight' && opts.lineTint !== undefined
        ? opts.lineTint
        : pick(spec.enabled ?? true, variant);
    const visions: readonly Vision[] = spec.visions === 'all' ? ALL_VISIONS : ['normal'];
    const visibility = pick(spec.visibility, variant);
    if (!enabled) {
      const src = spec.color ? get(assertToken(spec.color, name)).hex : base.hex;
      return {
        name,
        kind: 'tint',
        hex: withAlpha(src, 0),
        actual: hexToOklch(src),
        checks: [],
        alpha: 0,
        visibility: 0,
        composite: base.hex,
        how: 'disabled in this variant',
      };
    }
    let colorHex: string;
    let k: number;
    let how: string;
    if (spec.optimize && spec.pairWith) {
      const partnerName = assertToken(spec.pairWith.token, name);
      const partner = T[partnerName] as TintSpec;
      const objective = variant === 'light' ? 'maxY' : 'minY';
      const [from, to] = pick(spec.optimize, variant);
      const [pFrom, pTo] = pick(partner.optimize!, variant);
      const pHues: number[] = [];
      for (let h = pFrom; h <= pTo; h += 2) pHues.push(h);
      let best: { a: TintResult; b: TintResult; score: number } | undefined;
      // Leader: best tint per 10° block of its range; partner: best tint that avoids it.
      for (let h0 = from; h0 <= to; h0 += 10) {
        const hues = [0, 2, 4, 6, 8].map((d) => h0 + d).filter((h) => h <= to);
        let a: TintResult;
        try {
          a = optimizeTint({
            base: base.hex,
            deltaE: visibility,
            visions,
            objective,
            maxAlpha: spec.maxAlpha,
            hues,
          });
        } catch {
          continue;
        }
        let b: TintResult;
        try {
          b = optimizeTint({
            base: base.hex,
            deltaE: pick(partner.visibility, variant),
            visions,
            objective,
            maxAlpha: partner.maxAlpha,
            hues: pHues,
            avoid: [{ composite: a.compositeHex, deltaE: spec.pairWith.deltaE }],
          });
        } catch {
          continue;
        }
        const score =
          objective === 'maxY'
            ? Math.min(a.compositeY, b.compositeY)
            : -Math.max(a.compositeY, b.compositeY);
        if (!best || score > best.score + 1e-12) best = { a, b, score };
      }
      if (!best) throw new InfeasibleError(`${name}+${partnerName}: no visible, distinct pair`);
      const finish = (n: TokenName, r: TintResult, extra: string): ResolvedToken => ({
        name: n,
        kind: 'tint',
        hex: withAlpha(r.tintHex, r.alpha),
        actual: hexToOklch(r.tintHex),
        checks: [],
        alpha: r.alpha,
        visibility: r.deltaE,
        composite: r.compositeHex,
        how: `jointly optimized with ${extra}: h ${r.tint.h.toFixed(0)}, α ${r.alpha}/255, limited by ${r.limitingVision}`,
      });
      pairResults.set(partnerName, finish(partnerName, best.b, name));
      return finish(name, best.a, partnerName);
    }
    if (spec.optimize) {
      const [from, to] = pick(spec.optimize, variant);
      const hues: number[] = [];
      for (let h = from; h <= to; h += 2) hues.push(h);
      const r = optimizeTint({
        base: base.hex,
        deltaE: visibility,
        visions,
        objective: variant === 'light' ? 'maxY' : 'minY',
        maxAlpha: spec.maxAlpha,
        hues,
        ...(spec.maxCompositeChroma === undefined
          ? {}
          : { maxCompositeChroma: pick(spec.maxCompositeChroma, variant) }),
      });
      colorHex = r.tintHex;
      k = r.alpha;
      how = `optimized in h ${from}–${to}: h ${r.tint.h.toFixed(0)}, α ${k}/255, limited by ${r.limitingVision}`;
    } else {
      colorHex = get(assertToken(spec.color!, name)).hex;
      // Fixed tints are neutral (tint.neutral): greys are preserved by every CVD simulation, so
      // normal-vision visibility is the visibility for everyone (checked in the palette tests).
      k = minAlphaForVisibility(colorHex, base.hex, visibility);
      if (k < 0 || k > spec.maxAlpha) {
        throw new InfeasibleError(
          `${name}: visibility ${visibility} needs alpha ${k} > ${spec.maxAlpha}`,
        );
      }
      how = `smallest alpha with ΔE_OK ≥ ${visibility}: ${k}/255`;
    }
    const compositeHex = toHex(compositeStack(base.hex, [{ hex: colorHex, alphaByte: k }]));
    const achieved = Math.min(
      ...visions.map((v) =>
        deltaEOK(seenAs(parseHex(compositeHex), v), seenAs(parseHex(base.hex), v)),
      ),
    );
    return {
      name,
      kind: 'tint',
      hex: withAlpha(colorHex, k),
      actual: hexToOklch(colorHex),
      checks: [],
      alpha: k,
      visibility: achieved,
      composite: compositeHex,
      how,
    };
  };

  /** Shared machinery for anything that must be readable on a set of backdrops. */
  const readable = (name: string, on: readonly Backdrop[], min: number) => {
    const backdrops = on.map((b) => backdrop(b, name));
    const dir: Direction = directionAgainst(backdrops[0]!.hex);
    for (const b of backdrops) {
      if (directionAgainst(b.hex) !== dir) {
        throw new Error(
          `${name}: backdrops ${backdrops[0]!.label} and ${b.label} are on opposite sides`,
        );
      }
    }
    const worst = (hex: string, b: ResolvedBackdrop): number => {
      const y = relativeLuminance(parseHex(hex));
      return Math.min(
        ...b.candidates.map((c) => directionalContrast(y, relativeLuminance(parseHex(c)), dir)),
      );
    };
    const worstAll = (hex: string): number => Math.min(...backdrops.map((b) => worst(hex, b)));
    const passesAll = (hex: string): boolean => worstAll(hex) >= min;
    /** L for a target on the least favourable backdrop. */
    let capped = false;
    const solveL = (h: number, C: number, target: number): { L: number; decisive: string } => {
      // `target` is an aim; if it is out of reach, take the most extreme lightness. `min` is
      // still enforced by quantize() below, which throws if even that is not enough.
      const Ls = backdrops.map((b) => {
        try {
          return solveLightness({ h, C, against: b.hex, target, direction: dir });
        } catch (e) {
          if (!(e instanceof InfeasibleError)) throw e;
          capped = true;
          return dir === 'darker' ? L_FLOOR : 1;
        }
      });
      const L = dir === 'darker' ? Math.min(...Ls) : Math.max(...Ls);
      return { L, decisive: backdrops[Ls.indexOf(L)]!.label };
    };
    const checks = (hex: string): ContrastCheck[] =>
      backdrops.map((b) => {
        const contrast = worst(hex, b);
        return { against: b.label, contrast, min, pass: contrast >= min };
      });
    const step = dir === 'darker' ? -QUANTIZE_STEP : QUANTIZE_STEP;
    return { backdrops, dir, worstAll, passesAll, solveL, checks, step, wasCapped: () => capped };
  };

  const text = (name: TokenName, spec: TextSpec): ResolvedToken => {
    const r = readable(name, spec.on, spec.min);
    const h = hueOf(spec.hue);
    const C = chromaOf(spec.hue, spec.C, variant);
    const preferL = spec.preferL === undefined ? undefined : pick(spec.preferL, variant);
    const preferredPasses = (): boolean => {
      if (preferL === undefined) return false;
      try {
        quantize({ L: preferL, C, h }, { accept: r.passesAll, step: 0, maxSteps: 0 });
        return true;
      } catch (e) {
        if (e instanceof InfeasibleError) return false;
        throw e;
      }
    };
    let L: number;
    let how: string;
    if (preferL !== undefined && preferredPasses()) {
      L = preferL;
      how = `kept preferred L ${preferL}`;
    } else {
      const target = pick(spec.target, variant);
      const s = r.solveL(h, C, target);
      L = s.L;
      how = r.wasCapped()
        ? `target ${target}:1 unreachable, most extreme L used (${r.dir} text)`
        : `solved L for ${target}:1 on ${s.decisive} (${r.dir} text)`;
    }
    const q = quantize({ L, C, h }, { accept: r.passesAll, step: r.step });
    if (q.steps > 0) how += `, +${q.steps} quantization step(s)`;
    return {
      name,
      kind: 'text',
      hex: q.hex,
      ideal: q.ideal,
      actual: hexToOklch(q.hex),
      requestedC: C,
      checks: r.checks(q.hex),
      how,
    };
  };

  /**
   * The syntax group: candidates on a grid of (contrast in range) × (chroma multipliers),
   * each quantized with the usual rule; then maximin of the smallest normalized ΔE_OK
   * (ΔE / MIN_DELTA_E[vision]) over all pairs and visions, ties → closest to design L.
   */
  const solveSyntaxGroup = (): void => {
    const [lo, hi] = opts.syntaxRange ?? SYNTAX.range[variant];
    const r = readable('syntax', SYNTAX.on, SYNTAX.min);
    interface Cand {
      readonly hex: string;
      readonly L: number;
      readonly C: number;
      readonly seen: readonly Oklab[];
      /** Worst contrast over the code backdrops (for the hierarchy rule). */
      readonly cr: number;
      readonly recessive: boolean;
    }
    const seenAll = (hex: string): Oklab[] => ALL_VISIONS.map((v) => seenAs(parseHex(hex), v));
    const cand = (hex: string, recessive: boolean): Cand => {
      const actual = hexToOklch(hex);
      return { hex, L: actual.L, C: actual.C, seen: seenAll(hex), cr: r.worstAll(hex), recessive };
    };
    const excluded = [...flavor.exclude, ...(opts.exclude ?? [])];
    const members = syntaxTokens.filter((n) => !excluded.includes(n));
    const anchorDeltaE = opts.anchorDeltaE ?? SYNTAX.anchorDeltaE;
    // Excluded members still get a color (their design value), but take no part in the group.
    for (const name of syntaxTokens.filter((n) => !members.includes(n))) {
      const spec = T[name] as SyntaxSpec;
      const h = hueOf(spec.hue);
      const C0 = chromaOf(spec.hue, spec.C, variant);
      const q = quantize(
        { L: r.solveL(h, C0, pick(spec.design, variant)).L, C: C0, h },
        { accept: r.passesAll, step: r.step },
      );
      done.set(name, {
        name,
        kind: 'syntax',
        hex: q.hex,
        actual: hexToOklch(q.hex),
        requestedC: C0,
        checks: r.checks(q.hex),
        how: 'excluded from the syntax group (design value, not used by roles)',
      });
    }
    const items = members.map((name) => {
      const spec = T[name] as SyntaxSpec;
      const h = hueOf(spec.hue);
      const C0 = chromaOf(spec.hue, spec.C, variant);
      const designL = r.solveL(h, C0, pick(spec.design, variant)).L;
      const design = quantize({ L: designL, C: C0, h }, { accept: r.passesAll, step: r.step });
      const opts2 = new Map<string, Cand>();
      // Fixed 0.1 step in contrast: grids for nested ranges are nested, so widening the range
      // can only add candidates.
      const steps = Math.round((hi - lo) / 0.1);
      for (let i = 0; i <= steps; i++) {
        const target = lo + i * 0.1;
        for (const m of SYNTAX.chroma) {
          if (m > (spec.maxChromaScale ?? Infinity)) continue;
          const C = C0 * m;
          const L = r.solveL(h, C, target).L;
          const q = quantize({ L, C, h }, { accept: r.passesAll, step: r.step });
          if (r.worstAll(q.hex) > hi + 0.05) continue; // quantization pushed it past the cap
          if (spec.anchored && deltaEOKHex(q.hex, design.hex) > anchorDeltaE) continue;
          if (spec.minL !== undefined && hexToOklch(q.hex).L < pick(spec.minL, variant)) continue;
          if (!opts2.has(q.hex)) opts2.set(q.hex, cand(q.hex, !!spec.recessive));
        }
      }
      const minL = spec.minL === undefined ? undefined : pick(spec.minL, variant);
      if (minL !== undefined && opts2.size === 0) {
        throw new InfeasibleError(
          `${name}: no candidate with L ≥ ${minL} reaches ${lo}:1 on every code backdrop`,
        );
      }
      if (!opts2.has(design.hex) && (minL === undefined || hexToOklch(design.hex).L >= minL)) {
        opts2.set(design.hex, cand(design.hex, !!spec.recessive));
      }
      const options = [...opts2.values()].sort((a, b) => (a.hex < b.hex ? -1 : 1));
      const designIdx = Math.max(
        0,
        options.findIndex((o) => o.hex === design.hex),
      );
      const designLab = hexToOklch(design.hex);
      return {
        id: name as string,
        options,
        design: designIdx,
        cost: (o: Cand) => (o.L - designLab.L) ** 2 + (o.C - designLab.C) ** 2,
      };
    });
    // Fixed colors syntax must also differ from.
    for (const f of SYNTAX.alsoDistinctFrom) {
      const hex = get(f).hex;
      items.push({
        id: f,
        options: [cand(hex, false)],
        design: 0,
        cost: () => 0,
      });
    }
    const result = maximin(items, (a, b) => {
      // Hierarchy: a recessive member (the comment) has the LEAST contrast of the group. A pair
      // that inverts it scores below every legal pair.
      if ((a.recessive && b.cr < a.cr - 1e-9) || (b.recessive && a.cr < b.cr - 1e-9)) {
        return { value: -1, label: 'hierarchy (comment must be the most recessive)' };
      }
      let value = Infinity;
      let label = '';
      ALL_VISIONS.forEach((v, i) => {
        const ratio = deltaEOK(a.seen[i]!, b.seen[i]!) / MIN_DELTA_E[v];
        if (ratio < value) {
          value = ratio;
          label = v;
        }
      });
      return { value, label };
    });
    result.choice.forEach((c, i) => {
      const name = items[i]!.id;
      if (!isTokenName(name) || T[name].kind !== 'syntax') return;
      done.set(name, {
        name,
        kind: 'syntax',
        hex: c.hex,
        actual: hexToOklch(c.hex),
        requestedC: c.C,
        checks: r.checks(c.hex),
        how: `syntax maximin in [${lo}, ${hi}]`,
      });
    });
    syntaxReport = {
      minRatio: result.min,
      active: { a: result.active.a, b: result.active.b, vision: result.active.label },
      range: [lo, hi],
      passes: result.passes,
    };
  };

  const tokens = Object.fromEntries(TOKEN_NAMES.map((n) => [n, get(n)])) as Record<
    TokenName,
    ResolvedToken
  >;
  return { variant, tokens, syntax: syntaxReport! };
}
