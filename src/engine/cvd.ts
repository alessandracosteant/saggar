import { fromLinear, parseHex, toHex, toLinear } from './srgb.ts';
import type { LinearRgb } from './types.ts';

/**
 * Simulated dichromacies. Tritanopia is simulated with TWO models, because Machado 2009 is
 * primarily validated for protan/deutan and models tritanopia less well than Brettel 1997.
 * Every check runs on both; where they disagree, the more conservative one decides.
 */
export type Deficiency = 'protanopia' | 'deuteranopia' | 'tritanopia' | 'tritanopiaBrettel';
export const DEFICIENCIES: readonly Deficiency[] = [
  'protanopia',
  'deuteranopia',
  'tritanopia',
  'tritanopiaBrettel',
];

type Row = readonly [number, number, number];
type Matrix3 = readonly [Row, Row, Row];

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
export const MACHADO_2009: Record<'protanopia' | 'deuteranopia' | 'tritanopia', Matrix3> = {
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

/**
 * Brettel, Viénot & Mollon 1997, "Computerized simulation of color appearance for
 * dichromats", JOSA A 14(10):2647, 1997, doi:10.1364/JOSAA.14.002647. Tritanopia: projection onto one of TWO half-planes in
 * LMS, chosen by the side of a separation plane.
 *
 * Precomputed parameters (linear sRGB in and out) from libDaltonLens (public domain,
 * https://github.com/DaltonLens/libDaltonLens, libDaltonLens.c, checked on 2026-11-25):
 * sRGB→XYZ per the sRGB standard, Smith & Pokorny 1975 cone fundamentals, sRGB white as the
 * neutral axis.
 */
export const BRETTEL_1997_TRITAN = {
  plane1: [
    [1.01277, 0.13548, -0.14826],
    [-0.01243, 0.86812, 0.14431],
    [0.07589, 0.805, 0.11911],
  ],
  plane2: [
    [0.93678, 0.18979, -0.12657],
    [0.06154, 0.81526, 0.1232],
    [-0.37562, 1.12767, 0.24796],
  ],
  separationNormal: [0.03901, -0.02788, -0.01113],
} as const satisfies { plane1: Matrix3; plane2: Matrix3; separationNormal: Row };

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const apply = (m: Matrix3, [r, g, b]: LinearRgb): LinearRgb =>
  m.map((row) => clamp01(row[0] * r + row[1] * g + row[2] * b)) as unknown as LinearRgb;

export function simulateLinear(rgb: LinearRgb, deficiency: Deficiency): LinearRgb {
  if (deficiency === 'tritanopiaBrettel') {
    const n = BRETTEL_1997_TRITAN.separationNormal;
    const side = rgb[0] * n[0] + rgb[1] * n[1] + rgb[2] * n[2];
    return apply(side >= 0 ? BRETTEL_1997_TRITAN.plane1 : BRETTEL_1997_TRITAN.plane2, rgb);
  }
  return apply(MACHADO_2009[deficiency], rgb);
}

/** How a hex color looks to a dichromat (approximately), as the nearest hex. */
export function simulateHex(hex: string, deficiency: Deficiency): string {
  return toHex(fromLinear(simulateLinear(toLinear(parseHex(hex)), deficiency)));
}
