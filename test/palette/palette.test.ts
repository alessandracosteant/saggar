import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  contrastRatio,
  deltaEOK,
  seenAs,
  hexToOklch,
  isOklchInGamut,
  maxAlphaByte,
  parseHex,
  relativeLuminance,
  solveContrastColor,
} from '../../src/engine/index.ts';
import { VISIONS } from '../../src/palette/distinguish.ts';
import { FLAVORS, type Flavor } from '../../src/palette/flavors.ts';
import { HUES, VARIANTS } from '../../src/palette/hues.ts';
import { resolvePalette } from '../../src/palette/resolve.ts';
import {
  pick,
  SYNTAX,
  SYNTAX_TOKENS,
  THRESHOLD,
  TOKEN_NAMES,
  TOKENS,
  type TokenName,
  type TokenSpec,
} from '../../src/palette/tokens.ts';
import { DIRECTIONS } from '../../src/theme/directions.ts';
import { paletteFor } from '../../src/theme/vscode.ts';

/** The spec of a token in a given palette flavor (flavor overrides win). */
const specOf = (n: TokenName, flavor: Flavor['id'] = 'saggar'): TokenSpec =>
  FLAVORS[flavor].overrides[n] ?? TOKENS[n];
const CASES = VARIANTS.flatMap((v) => Object.values(DIRECTIONS).map((d) => [v, d.id] as const));

describe.each(CASES)('%s palette, direction %s', (variant, dirId) => {
  const d = DIRECTIONS[dirId];
  const p = paletteFor(variant, d);

  it('every token resolves to a valid hex', () => {
    for (const n of TOKEN_NAMES) expect(p.tokens[n].hex, n).toMatch(/^#[0-9A-F]{6}([0-9A-F]{2})?$/);
  });

  it('every requested color is inside sRGB', () => {
    for (const n of TOKEN_NAMES) {
      const ideal = p.tokens[n].ideal;
      if (ideal) expect(isOklchInGamut(ideal), n).toBe(true);
    }
  });

  it('every text token meets its minimum on every backdrop (worst case over rounding)', () => {
    for (const n of TOKEN_NAMES) {
      const spec = specOf(n, d.flavor);
      if (spec.kind !== 'text') continue;
      expect(p.tokens[n].checks.length, n).toBe(spec.on.length);
      for (const c of p.tokens[n].checks) {
        expect(c.contrast, `${n} on ${c.against}`).toBeGreaterThanOrEqual(spec.min);
      }
    }
  });

  it('syntax tokens meet 4.5:1 on every code backdrop and stay within the range cap', () => {
    const [, cap] = SYNTAX.range[variant];
    for (const n of SYNTAX_TOKENS) {
      const checks = p.tokens[n].checks;
      expect(checks.length, n).toBe(SYNTAX.on.length);
      for (const c of checks) {
        expect(c.contrast, `${n} on ${c.against}`).toBeGreaterThanOrEqual(SYNTAX.min);
      }
      expect(Math.min(...checks.map((c) => c.contrast)), n).toBeLessThanOrEqual(cap + 0.05);
    }
  });

  it('thresholds are the documented ones', () => {
    expect(TOKENS.fg.min).toBe(THRESHOLD.primaryText);
    expect(SYNTAX.min).toBe(THRESHOLD.text);
    expect(TOKENS.focus.min).toBeGreaterThanOrEqual(THRESHOLD.nonText);
    expect(TOKENS['border.control'].min).toBeGreaterThanOrEqual(THRESHOLD.nonText);
  });

  it('enabled tints reach their visibility target in every vision, within the cap', () => {
    for (const n of TOKEN_NAMES) {
      const spec = specOf(n, d.flavor);
      if (spec.kind !== 'tint') continue;
      const t = p.tokens[n];
      expect(t.alpha!, n).toBeLessThanOrEqual(spec.maxAlpha);
      if (!pick(spec.enabled ?? true, variant)) {
        expect(t.alpha, n).toBe(0);
        continue;
      }
      expect(t.visibility!, n).toBeGreaterThanOrEqual(pick(spec.visibility, variant));
    }
  });

  it('chromatic text keeps its hue (same tints by day and by night)', () => {
    for (const n of TOKEN_NAMES) {
      const spec = specOf(n, d.flavor);
      if ((spec.kind !== 'text' && spec.kind !== 'syntax') || spec.hue === 'neutral') continue;
      const actual = hexToOklch(p.tokens[n].hex);
      if (actual.C < 0.03) continue; // hue is meaningless near grey
      const dh = Math.abs(((actual.h - HUES[spec.hue].h + 540) % 360) - 180);
      expect(dh, n).toBeLessThan(6);
    }
  });

  it('resolved palette snapshot', () => {
    expect(Object.fromEntries(TOKEN_NAMES.map((n) => [n, p.tokens[n].hex]))).toMatchSnapshot();
  });
});

describe('the strong-tint design was infeasible (regression record)', () => {
  it('in light, no tint keeps a 4.5:1 comment readable if the comment was solved on bare bg', () => {
    const bg = resolvePalette('light').tokens.bg.hex;
    const comment = solveContrastColor({ h: 95, C: 0.02, against: bg, target: 4.5 }).hex;
    expect(contrastRatio(comment, bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(comment, bg)).toBeLessThan(4.6);
    expect(maxAlphaByte('#5484B4', bg, [{ text: comment, min: 4.5 }])).toBeLessThan(10);
  });
});

describe('property: random text specs resolve within gamut and above their minimum', () => {
  it('holds for arbitrary hue/chroma/target', () => {
    const bgs = {
      light: resolvePalette('light').tokens.bg.hex,
      dark: resolvePalette('dark').tokens.bg.hex,
    };
    fc.assert(
      fc.property(
        fc.constantFrom(...VARIANTS),
        fc.double({ min: 0, max: 359.9, noNaN: true }),
        fc.double({ min: 0, max: 0.14, noNaN: true }),
        fc.double({ min: 3, max: 7.5, noNaN: true }),
        (variant, h, C, target) => {
          const bg = bgs[variant];
          const r = solveContrastColor({ h, C, against: bg, target });
          expect(isOklchInGamut(r.ideal)).toBe(true);
          expect(contrastRatio(r.hex, bg)).toBeGreaterThanOrEqual(target);
          const darker = relativeLuminance(parseHex(r.hex)) < relativeLuminance(parseHex(bg));
          expect(darker).toBe(variant === 'light');
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe('diff tints: "removed" never looks like "added"', () => {
  it.each(CASES)('%s/%s: ΔE_OK ≥ 0.04 between composites in every vision', (variant, dirId) => {
    const t = paletteFor(variant, DIRECTIONS[dirId]).tokens;
    for (const v of VISIONS) {
      const a = parseHex(t['diff.add'].composite!);
      const b = parseHex(t['diff.remove'].composite!);
      expect(deltaEOK(seenAs(a, v), seenAs(b, v)), v).toBeGreaterThanOrEqual(0.04);
    }
  });
});
