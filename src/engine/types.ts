/** Gamma-encoded sRGB, each channel in [0, 1]. This is what a hex code stores. */
export type Srgb = readonly [r: number, g: number, b: number];

/**
 * Linear-light sRGB. Channels are in [0, 1] for colors inside the sRGB gamut
 * and fall outside that range when a color is out of gamut.
 */
export type LinearRgb = readonly [r: number, g: number, b: number];

/** OKLab (Ottosson 2020). L is perceived lightness in [0, 1]; a and b are opponent axes. */
export interface Oklab {
  readonly L: number;
  readonly a: number;
  readonly b: number;
}

/** OKLCH: OKLab in polar form. C is chroma (≥ 0), h is hue in degrees [0, 360). */
export interface Oklch {
  readonly L: number;
  readonly C: number;
  readonly h: number;
}
