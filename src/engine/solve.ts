import {
  directionAgainst,
  directionalContrast,
  luminanceOfLinear,
  relativeLuminance,
  type Direction,
} from './contrast.ts';
import { deltaEOK } from './difference.ts';
import { gamutMap } from './gamut.ts';
import { hexToOklab, oklchToLinear, oklchToOklab } from './oklab.ts';
import { bytesToHex, floorCeilCandidates, fromLinear, parseHex } from './srgb.ts';
import type { Oklch } from './types.ts';

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/**
 * WCAG luminance of the gamut-mapped color at (L, C, h). Channels are clamped to [0, 1]
 * (what the screen shows): gamut mapping tolerates ±1e-7 of float noise, which would otherwise
 * make luminance wobble by ~1e-9 near black.
 */
export function luminanceAt(L: number, C: number, h: number): number {
  const [r, g, b] = oklchToLinear(gamutMap({ L, C, h }));
  return luminanceOfLinear([clamp01(r), clamp01(g), clamp01(b)]);
}

export interface LightnessRequest {
  readonly h: number;
  readonly C: number;
  /** Background the text sits on, as a final (quantized) hex. */
  readonly against: string;
  /** Contrast ratio to hit. The solver returns the L closest to the background that reaches it. */
  readonly target: number;
  /** Defaults to the side of the background with more headroom. */
  readonly direction?: Direction;
}

export class InfeasibleError extends Error {}

const ITERATIONS = 60;

/**
 * Lower end of the L search domain. Below it linear channels are ~1e-8, smaller than the gamut
 * tolerance, so "in gamut" stops meaning anything and luminance wobbles at the 1e-9 level.
 * It costs nothing: every color with L < 0.02 quantizes to #000000 (L 0.02 → Y ≈ 8e-6 → byte 0.03).
 */
export const L_FLOOR = 0.02;

/**
 * Bisection on L for the lightness at which the (gamut-mapped) color reaches `target`
 * contrast against the background, on the requested side.
 *
 * Precondition: luminance is non-decreasing in L at fixed (C, h) after gamut mapping.
 * test/engine/monotonic.test.ts checks it on the whole range we use; without it,
 * bisection could converge to the wrong crossing.
 *
 * Returns L* on the SAFE side: contrast(L*) ≥ target (up to float precision).
 */
export function solveLightness(req: LightnessRequest): number {
  const yBg = relativeLuminance(parseHex(req.against));
  const dir = req.direction ?? directionAgainst(req.against);
  const f = (L: number): number => directionalContrast(luminanceAt(L, req.C, req.h), yBg, dir);

  // darker: f decreases with L, search [L_FLOOR, 1] keeping f(pass) ≥ target at the low end.
  // lighter: f increases with L, keeping f(pass) ≥ target at the high end.
  let pass = dir === 'darker' ? L_FLOOR : 1;
  let fail = dir === 'darker' ? 1 : L_FLOOR;
  if (f(pass) < req.target) {
    throw new InfeasibleError(
      `Contrast ${req.target} on ${req.against} is unreachable for h=${req.h}, C=${req.C} ` +
        `(max ${f(pass).toFixed(3)}).`,
    );
  }
  if (f(fail) >= req.target) return fail;
  for (let i = 0; i < ITERATIONS; i++) {
    const mid = (pass + fail) / 2;
    if (f(mid) >= req.target) pass = mid;
    else fail = mid;
  }
  return pass;
}

export interface QuantizeOptions {
  /** Final check on a concrete hex (e.g. "contrast ≥ 4.5 against bg"). */
  readonly accept: (hex: string) => boolean;
  /** Lightness change per retry, signed: negative moves darker, positive lighter. */
  readonly step: number;
  readonly maxSteps?: number;
}

export interface QuantizeResult {
  readonly hex: string;
  /** The gamut-mapped color we were trying to represent. */
  readonly ideal: Oklch;
  readonly deltaE: number;
  /** How many L steps were needed before some candidate passed. */
  readonly steps: number;
  /** Candidates (from step 0) that were rejected by `accept`. */
  readonly rejected: readonly string[];
}

/**
 * The quantization rule. Rounding to the nearest hex can break a constraint that the ideal
 * color met exactly (e.g. #B65838 on #FAF9F5 gives 4.4875 < 4.5). So:
 *   1. take the 8 floor/ceil combinations of the three channels,
 *   2. keep those that pass `accept`,
 *   3. return the one with the smallest ΔE_OK from the ideal color;
 *   4. if none passes, move L by one `step` and repeat (ΔE is still measured from the ideal).
 */
export function quantize(ideal: Oklch, opts: QuantizeOptions): QuantizeResult {
  const target = gamutMap(ideal);
  const targetLab = oklchToOklab(target);
  const maxSteps = opts.maxSteps ?? 200;
  let firstRejected: string[] | undefined;

  for (let steps = 0; steps <= maxSteps; steps++) {
    const current = gamutMap({ ...target, L: target.L + steps * opts.step });
    const encoded = fromLinear(oklchToLinear(current));
    const scored = floorCeilCandidates(encoded).map((bytes) => {
      const hex = bytesToHex(bytes);
      return { hex, ok: opts.accept(hex), dE: deltaEOK(hexToOklab(hex), targetLab) };
    });
    firstRejected ??= scored.filter((s) => !s.ok).map((s) => s.hex);
    const passing = scored
      .filter((s) => s.ok)
      .sort((x, y) => x.dE - y.dE || (x.hex < y.hex ? -1 : 1));
    if (passing.length > 0) {
      return {
        hex: passing[0]!.hex,
        ideal: target,
        deltaE: passing[0]!.dE,
        steps,
        rejected: firstRejected,
      };
    }
  }
  throw new InfeasibleError(`No hex near ${JSON.stringify(ideal)} passes after ${maxSteps} steps.`);
}

export interface ContrastColorRequest extends LightnessRequest {
  /** Hard floor checked on the final hex. Defaults to `target`. */
  readonly min?: number;
  /** Size of one L retry step in the quantization rule (default 0.001). */
  readonly step?: number;
}

export interface ContrastColorResult extends QuantizeResult {
  /** Exact solution before quantization. */
  readonly Lstar: number;
  readonly contrast: number;
  readonly direction: Direction;
}

/** Solve L for a contrast target, then quantize to a hex that still meets `min`. */
export function solveContrastColor(req: ContrastColorRequest): ContrastColorResult {
  const direction = req.direction ?? directionAgainst(req.against);
  const min = req.min ?? req.target;
  const Lstar = solveLightness({ ...req, direction });
  const bg = parseHex(req.against);
  const yBg = relativeLuminance(bg);
  const contrastOf = (hex: string): number =>
    directionalContrast(relativeLuminance(parseHex(hex)), yBg, direction);
  const stepSize = req.step ?? 0.001;
  const q = quantize(
    { L: Lstar, C: req.C, h: req.h },
    {
      accept: (hex) => contrastOf(hex) >= min,
      step: direction === 'darker' ? -stepSize : stepSize,
    },
  );
  return { ...q, Lstar, contrast: contrastOf(q.hex), direction };
}
