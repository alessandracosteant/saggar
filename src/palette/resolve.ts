/**
 * Turns token specifications into concrete colors for one variant.
 * Every decision is made by the engine; nothing here picks a hex by hand.
 */
import {
  bytesToHex,
  compositeStack,
  deltaEOKHex,
  directionAgainst,
  directionalContrast,
  floorCeilCandidates,
  gamutMap,
  hexToOklch,
  InfeasibleError,
  minAlphaForVisibility,
  parseHex,
  quantize,
  relativeLuminance,
  solveLightness,
  toHex,
  withAlpha,
  type Direction,
  type Layer,
  type Oklch,
} from '../engine/index.ts';
import { chromaFor, DARK_CHROMA_SCALE, HUES, NEUTRAL_HUE, type Variant } from './hues.ts';
import {
  pick,
  TOKEN_NAMES,
  TOKENS,
  type Backdrop,
  type HueRef,
  type SurfaceSpec,
  type TextSpec,
  type TintSpec,
  type TokenName,
  type TokenSpec,
} from './tokens.ts';

const NEUTRAL_TEXT_CHROMA = 0.012;
/** Retry step of the quantization rule (OKLCH lightness units). */
const QUANTIZE_STEP = 0.001;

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
  /** Requested color after gamut mapping (surfaces and text). */
  readonly ideal?: Oklch;
  /** What the opaque part of the hex actually is. */
  readonly actual: Oklch;
  /** Chroma requested by the spec, to report chroma lost to the gamut. */
  readonly requestedC?: number;
  readonly checks: readonly ContrastCheck[];
  /** Tints only: alpha byte and the ΔE_OK it achieves against its surface. */
  readonly alpha?: number;
  readonly visibility?: number;
  /** How the value was obtained, for the report. */
  readonly how: string;
}

export type Palette = Readonly<Record<TokenName, ResolvedToken>>;

const isTokenName = (n: string): n is TokenName => n in TOKENS;

function assertToken(n: string, from: string): TokenName {
  if (!isTokenName(n)) throw new Error(`${from}: unknown token "${n}"`);
  return n;
}

function hueOf(ref: HueRef): number {
  return ref === 'neutral' ? NEUTRAL_HUE : HUES[ref].h;
}

function chromaOf(ref: HueRef, explicit: number | undefined, variant: Variant): number {
  const scale = variant === 'dark' ? DARK_CHROMA_SCALE : 1;
  if (explicit !== undefined) return explicit * scale;
  if (ref === 'neutral') return NEUTRAL_TEXT_CHROMA * scale;
  return chromaFor(HUES[ref], variant);
}

/** A backdrop reduced to numbers: a representative hex and every rounding of it. */
interface ResolvedBackdrop {
  readonly label: string;
  readonly hex: string;
  readonly candidates: readonly string[];
}

export function resolvePalette(variant: Variant): Palette {
  const done = new Map<TokenName, ResolvedToken>();
  const visiting = new Set<TokenName>();

  const get = (name: TokenName): ResolvedToken => {
    const hit = done.get(name);
    if (hit) return hit;
    if (visiting.has(name)) throw new Error(`Cycle in token graph at ${name}`);
    visiting.add(name);
    const spec: TokenSpec = TOKENS[name];
    const r =
      spec.kind === 'surface'
        ? surface(name, spec)
        : spec.kind === 'tint'
          ? tint(name, spec)
          : text(name, spec);
    visiting.delete(name);
    done.set(name, r);
    return r;
  };

  const backdrop = (b: Backdrop, from: string): ResolvedBackdrop => {
    const [first, ...rest] = typeof b === 'string' ? [b] : b;
    const base = get(assertToken(first, from));
    if (base.kind !== 'surface') throw new Error(`${from}: backdrop must start with a surface`);
    const layers: Layer[] = rest.map((n) => {
      const t = get(assertToken(n, from));
      if (t.kind !== 'tint' || t.alpha === undefined) {
        throw new Error(`${from}: "${n}" is not a tint`);
      }
      return { hex: t.hex.slice(0, 7), alphaByte: t.alpha };
    });
    const label = [first, ...rest].join('+');
    if (layers.length === 0) return { label, hex: base.hex, candidates: [base.hex] };
    const mixed = compositeStack(base.hex, layers);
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
      how: 'explicit L',
    };
  };

  const tint = (name: TokenName, spec: TintSpec): ResolvedToken => {
    const color = get(assertToken(spec.color, name));
    const base = get(assertToken(spec.on, name));
    const visibility = pick(spec.visibility, variant);
    const k = minAlphaForVisibility(color.hex, base.hex, visibility);
    if (k < 0 || k > spec.maxAlpha) {
      throw new InfeasibleError(
        `${name}: visibility ΔE ${visibility} on ${spec.on} needs alpha ${k}, above the cap ${spec.maxAlpha}`,
      );
    }
    const hex = withAlpha(color.hex, k);
    const achieved = deltaEOKHex(
      toHex(compositeStack(base.hex, [{ hex: color.hex, alphaByte: k }])),
      base.hex,
    );
    return {
      name,
      kind: 'tint',
      hex,
      actual: color.actual,
      checks: [],
      alpha: k,
      visibility: achieved,
      how: `smallest alpha with ΔE_OK ≥ ${visibility} on ${spec.on}: ${k}/255`,
    };
  };

  const text = (name: TokenName, spec: TextSpec): ResolvedToken => {
    const backdrops = spec.on.map((b) => backdrop(b, name));
    const h = hueOf(spec.hue);
    const C = chromaOf(spec.hue, spec.C, variant);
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
    const passesAll = (hex: string): boolean => backdrops.every((b) => worst(hex, b) >= spec.min);

    const preferL = spec.preferL === undefined ? undefined : pick(spec.preferL, variant);
    const preferredPasses = (): boolean => {
      if (preferL === undefined) return false;
      try {
        quantize({ L: preferL, C, h }, { accept: passesAll, step: 0, maxSteps: 0 });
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
      // The least favourable backdrop is the one that needs the most extreme L.
      const Ls = backdrops.map((b) =>
        solveLightness({ h, C, against: b.hex, target, direction: dir }),
      );
      L = dir === 'darker' ? Math.min(...Ls) : Math.max(...Ls);
      const decisive = backdrops[Ls.indexOf(L)]!.label;
      how = `solved L for ${target}:1 on ${decisive}`;
    }
    const q = quantize(
      { L, C, h },
      { accept: passesAll, step: dir === 'darker' ? -QUANTIZE_STEP : QUANTIZE_STEP },
    );
    if (q.steps > 0) how += `, +${q.steps} quantization step(s)`;
    const checks = backdrops.map((b) => {
      const contrast = worst(q.hex, b);
      return { against: b.label, contrast, min: spec.min, pass: contrast >= spec.min };
    });
    return {
      name,
      kind: 'text',
      hex: q.hex,
      ideal: q.ideal,
      actual: hexToOklch(q.hex),
      requestedC: C,
      checks,
      how,
    };
  };

  return Object.fromEntries(TOKEN_NAMES.map((n) => [n, get(n)])) as Palette;
}
