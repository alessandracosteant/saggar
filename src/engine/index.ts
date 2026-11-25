/**
 * Saggar color engine — public API.
 *
 * Self-contained (no runtime dependencies) so it can be extracted into its own package later.
 * Everything theme-specific lives in src/palette and src/theme, never here.
 */
export type { LinearRgb, Oklab, Oklch, Srgb } from './types.ts';
export {
  bytesToHex,
  decodeChannel,
  encodeChannel,
  floorCeilCandidates,
  fromLinear,
  parseHex,
  toHex,
  toLinear,
  type Bytes,
} from './srgb.ts';
export {
  hexToOklab,
  hexToOklch,
  linearToOklab,
  oklabToLinear,
  oklabToOklch,
  oklchToHex,
  oklchToLinear,
  oklchToOklab,
} from './oklab.ts';
export { gamutMap, isInGamut, isOklchInGamut, maxChroma } from './gamut.ts';
export {
  contrastOfLuminances,
  contrastRatio,
  directionAgainst,
  directionalContrast,
  luminanceOfLinear,
  relativeLuminance,
  type Direction,
} from './contrast.ts';
export { deltaEOK, deltaEOKHex } from './difference.ts';
export {
  composite,
  compositeStack,
  maxAlphaByte,
  minAlphaForVisibility,
  withAlpha,
  worstContrastOverComposite,
  type AlphaRequirement,
  type Layer,
} from './alpha.ts';
export {
  BRETTEL_1997_TRITAN,
  DEFICIENCIES,
  MACHADO_2009,
  simulateHex,
  simulateLinear,
  type Deficiency,
} from './cvd.ts';
export {
  InfeasibleError,
  L_FLOOR,
  luminanceAt,
  quantize,
  solveContrastColor,
  solveLightness,
  type ContrastColorRequest,
  type ContrastColorResult,
  type LightnessRequest,
  type QuantizeOptions,
  type QuantizeResult,
} from './solve.ts';
export {
  maximin,
  minVisibleAlpha,
  optimizeTint,
  seenAs,
  type MaximinItem,
  type MaximinResult,
  type PairScore,
  type TintResult,
  type TintSearch,
  type Vision,
} from './optimize.ts';
