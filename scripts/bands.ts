/**
 * Prints, for every hue and both variants, the band of OKLCH lightness L in which a text color
 *   (a) reaches a WCAG contrast threshold against the background, and
 *   (b) can still have its full chroma inside sRGB.
 * The intersection is the "room" the palette has for that hue. Narrow band = tight constraint.
 *
 *   npm run bands
 */
import {
  directionAgainst,
  directionalContrast,
  luminanceAt,
  maxChroma,
  parseHex,
  relativeLuminance,
  solveLightness,
} from '../src/engine/index.ts';
import { chromaFor, HUES, NEUTRAL_HUE, VARIANTS, type Hue } from '../src/palette/hues.ts';
import { resolvePalette } from '../src/palette/resolve.ts';

const THRESHOLDS = [3, 4.5, 7] as const;
const GRID = 2000; // L resolution 0.0005
const BAR = 50;

interface Row {
  name: string;
  h: number;
  C: number;
  bounds: Record<(typeof THRESHOLDS)[number], number>;
  /** Interval of L where maxChroma(L, h) ≥ C. */
  chromaBand: [number, number] | null;
}

function chromaBand(C: number, h: number): [number, number] | null {
  let lo: number | null = null;
  let hi: number | null = null;
  for (let i = 0; i <= GRID; i++) {
    const L = i / GRID;
    if (maxChroma(L, h) >= C) {
      lo ??= L;
      hi = L;
    }
  }
  return lo === null || hi === null ? null : [lo, hi];
}

function bar(lo: number, hi: number, mark: number, bgL: number): string {
  const cells: string[] = [];
  for (let i = 0; i < BAR; i++) {
    const L = (i + 0.5) / BAR;
    cells.push(L >= lo && L <= hi ? '█' : '·');
  }
  const put = (L: number, ch: string): void => {
    const i = Math.min(BAR - 1, Math.max(0, Math.floor(L * BAR)));
    cells[i] = ch;
  };
  put(mark, '|');
  put(bgL, 'B');
  return cells.join('');
}

const fmt = (x: number): string => x.toFixed(3);

for (const variant of VARIANTS) {
  const bgToken = resolvePalette(variant).tokens.bg;
  const bg = bgToken.hex;
  const bgSpec = { L: bgToken.actual.L };
  const dir = directionAgainst(bg);
  const yBg = relativeLuminance(parseHex(bg));
  console.log(
    `\n=== ${variant.toUpperCase()}  bg ${bg} (L ${bgSpec.L.toFixed(3)})  text goes ${dir}  ` +
      `— band = L where contrast ≥ 4.5 AND full chroma fits in sRGB`,
  );
  console.log(
    'hue        h      C     L@3.0  L@4.5  L@7.0  chroma-ok L     band@4.5 (width)   0 ─ L ─ 1   (| = L@4.5, B = bg)',
  );

  const entries: [string, Hue][] = [
    ['neutral', { h: NEUTRAL_HUE, C: 0.01 }],
    ...(Object.entries(HUES) as [string, Hue][]),
  ];
  for (const [name, hue] of entries) {
    const C = name === 'neutral' ? hue.C : chromaFor(hue, variant);
    const bounds = Object.fromEntries(
      THRESHOLDS.map((t) => [t, solveLightness({ h: hue.h, C, against: bg, target: t })]),
    ) as Row['bounds'];
    const cb = chromaBand(C, hue.h);
    const L45 = bounds[4.5];
    let band: [number, number] | null = null;
    if (cb) {
      band = dir === 'darker' ? [cb[0], Math.min(cb[1], L45)] : [Math.max(cb[0], L45), cb[1]];
      if (band[0] > band[1]) band = null;
    }
    const width = band ? band[1] - band[0] : 0;
    // At L@4.5, how much chroma is actually available?
    const cAt = maxChroma(L45, hue.h);
    const check = directionalContrast(luminanceAt(L45, C, hue.h), yBg, dir);
    console.log(
      [
        name.padEnd(8),
        hue.h.toFixed(1).padStart(6),
        C.toFixed(3).padStart(6),
        fmt(bounds[3]).padStart(7),
        fmt(bounds[4.5]).padStart(6),
        fmt(bounds[7]).padStart(6),
        (cb ? `${fmt(cb[0])}–${fmt(cb[1])}` : 'none').padStart(13),
        (band ? `${fmt(band[0])}–${fmt(band[1])} (${width.toFixed(3)})` : 'EMPTY').padStart(21),
        '  ' + bar(band?.[0] ?? 2, band?.[1] ?? 2, L45, bgSpec.L),
        cAt < C ? `  ⚠ at L@4.5 only C=${cAt.toFixed(3)} fits` : '',
        Math.abs(check - 4.5) > 1e-6 ? `  (check ${check.toFixed(4)})` : '',
      ].join(' '),
    );
  }
}
