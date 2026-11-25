/**
 * Distinguishability of syntax colors: pairwise ΔE_OK, for normal vision and after simulating
 * each dichromacy (Machado et al. 2009, severity 1.0).
 */
import { DEFICIENCIES, deltaEOKHex, simulateHex, type Deficiency } from '../engine/index.ts';
import type { Palette } from './resolve.ts';
import type { TokenName } from './tokens.ts';

export type Vision = 'normal' | Deficiency;
export const VISIONS: readonly Vision[] = ['normal', ...DEFICIENCIES];

/**
 * Minimum ΔE_OK between any two syntax colors.
 *
 * Calibration (see docs/math.md): ΔE_OK ≈ 0.02 is a just-noticeable difference for large
 * uniform patches (CSS Color 4 uses 0.02 as its JND). Syntax colors are thin glyph strokes,
 * where color discrimination is much worse than for large patches. We require 5× the JND for
 * normal vision and 2.5× under simulated dichromacy, where the simulation removes one opponent
 * axis entirely and only lightness plus the remaining axis can carry the difference.
 * These multipliers are a design decision to be validated visually (Phase 2), not a standard.
 */
export const MIN_DELTA_E: Record<Vision, number> = {
  normal: 0.1,
  protanopia: 0.05,
  deuteranopia: 0.05,
  tritanopia: 0.05,
  tritanopiaBrettel: 0.05,
};

export interface PairDistance {
  readonly a: TokenName;
  readonly b: TokenName;
  readonly vision: Vision;
  readonly deltaE: number;
  readonly pass: boolean;
}

export function simulate(hex: string, vision: Vision): string {
  return vision === 'normal' ? hex : simulateHex(hex, vision);
}

export function pairwise(palette: Palette, tokens: readonly TokenName[]): PairDistance[] {
  const out: PairDistance[] = [];
  for (const vision of VISIONS) {
    for (let i = 0; i < tokens.length; i++) {
      for (let j = i + 1; j < tokens.length; j++) {
        const a = tokens[i]!;
        const b = tokens[j]!;
        const deltaE = deltaEOKHex(
          simulate(palette.tokens[a].hex, vision),
          simulate(palette.tokens[b].hex, vision),
        );
        out.push({ a, b, vision, deltaE, pass: deltaE >= MIN_DELTA_E[vision] });
      }
    }
  }
  return out;
}
