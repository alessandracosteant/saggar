import { fromLinear, parseHex, toHex, toLinear } from './srgb.ts';
import type { LinearRgb } from './types.ts';

export type Deficiency = 'protanopia' | 'deuteranopia' | 'tritanopia';
export const DEFICIENCIES: readonly Deficiency[] = ['protanopia', 'deuteranopia', 'tritanopia'];

type Matrix3 = readonly [
  readonly [number, number, number],
  readonly [number, number, number],
  readonly [number, number, number],
];

/**
 * Severity 1.0 (dichromacy) matrices from Table 1 of
 * G. M. Machado, M. M. Oliveira, L. A. F. Fernandes, "A Physiologically-based Model for
 * Simulation of Color Vision Deficiency", IEEE TVCG 15(6):1291–1298, 2009.
 * Copied from https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html
 * (checked digit by digit on 2026-11-24).
 *
 * We apply them to LINEAR sRGB. The authors' page does not state the encoding explicitly;
 * see the TODO in docs/math.md.
 */
export const MACHADO_2009: Record<Deficiency, Matrix3> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

export function simulateLinear(rgb: LinearRgb, deficiency: Deficiency): LinearRgb {
  const m = MACHADO_2009[deficiency];
  const [r, g, b] = rgb;
  return m.map((row) => clamp01(row[0] * r + row[1] * g + row[2] * b)) as unknown as LinearRgb;
}

/** How a hex color looks to a dichromat (approximately), as the nearest hex. */
export function simulateHex(hex: string, deficiency: Deficiency): string {
  return toHex(fromLinear(simulateLinear(toLinear(parseHex(hex)), deficiency)));
}
