import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  contrastRatio,
  hexToOklch,
  isOklchInGamut,
  maxAlphaByte,
  parseHex,
  relativeLuminance,
  solveContrastColor,
} from '../../src/engine/index.ts';
import { pairwise, VISIONS, MIN_DELTA_E } from '../../src/palette/distinguish.ts';
import { HUES, VARIANTS } from '../../src/palette/hues.ts';
import { resolvePalette } from '../../src/palette/resolve.ts';
import {
  pick,
  SYNTAX_TOKENS,
  THRESHOLD,
  TOKEN_NAMES,
  TOKENS,
  type TokenName,
  type TokenSpec,
} from '../../src/palette/tokens.ts';

/** Widened view of a spec (TOKENS keeps literal types, which are too narrow to iterate on). */
const specOf = (n: TokenName): TokenSpec => TOKENS[n];

const palettes = Object.fromEntries(VARIANTS.map((v) => [v, resolvePalette(v)])) as Record<
  (typeof VARIANTS)[number],
  ReturnType<typeof resolvePalette>
>;

describe.each(VARIANTS)('%s palette', (variant) => {
  const p = palettes[variant];

  it('every token resolves to a valid hex', () => {
    for (const n of TOKEN_NAMES) expect(p[n].hex).toMatch(/^#[0-9A-F]{6}([0-9A-F]{2})?$/);
  });

  it('every requested color was gamut-mapped (ideal is inside sRGB)', () => {
    for (const n of TOKEN_NAMES) {
      const ideal = p[n].ideal;
      if (ideal) expect(isOklchInGamut(ideal), n).toBe(true);
    }
  });

  it('every text token meets its minimum on every backdrop (worst case over rounding)', () => {
    for (const n of TOKEN_NAMES) {
      const spec = specOf(n);
      if (spec.kind !== 'text') continue;
      expect(p[n].checks.length, n).toBe(spec.on.length);
      for (const c of p[n].checks) {
        expect(c.contrast, `${n} on ${c.against}`).toBeGreaterThanOrEqual(spec.min);
      }
    }
  });

  it('thresholds are the documented ones', () => {
    expect(TOKENS.fg.min).toBe(THRESHOLD.primaryText);
    for (const n of SYNTAX_TOKENS) {
      const spec = specOf(n);
      expect(spec.kind === 'text' && spec.min >= THRESHOLD.text, n).toBe(true);
    }
    expect(TOKENS.focus.min).toBeGreaterThanOrEqual(THRESHOLD.nonText);
  });

  it('tints reach their visibility target within the cap', () => {
    for (const n of TOKEN_NAMES) {
      const spec = specOf(n);
      if (spec.kind !== 'tint') continue;
      const t = p[n];
      expect(t.alpha!).toBeLessThanOrEqual(spec.maxAlpha);
      expect(t.visibility!).toBeGreaterThanOrEqual(pick(spec.visibility, variant));
    }
  });

  it('hues are shared by both variants (same theme by day and by night)', () => {
    for (const n of SYNTAX_TOKENS) {
      const spec = specOf(n);
      if (spec.kind !== 'text' || spec.hue === 'neutral') continue;
      expect(Math.abs(hexToOklch(p[n].hex).h - HUES[spec.hue].h), n).toBeLessThan(4);
    }
  });

  it('resolved palette snapshot', () => {
    expect(Object.fromEntries(TOKEN_NAMES.map((n) => [n, p[n].hex]))).toMatchSnapshot();
  });
});

describe('distinguishability (ΔE_OK, normal + simulated dichromacy)', () => {
  // KNOWN FAILURE, on purpose and visible: the provisional Phase 1 syntax palette does not yet
  // meet MIN_DELTA_E (worst: deuteranopia ochre–clay 0.015 in light). Phase 2 tunes hues and
  // lightness targets. `it.fails` turns red the moment the palette starts passing, so this
  // line must then become a plain `it`. Thresholds are NOT lowered to make it pass.
  it.fails.each(VARIANTS)('%s: every syntax pair is above MIN_DELTA_E', (variant) => {
    for (const d of pairwise(palettes[variant], SYNTAX_TOKENS)) {
      expect(d.deltaE, `${d.vision} ${d.a}–${d.b}`).toBeGreaterThanOrEqual(MIN_DELTA_E[d.vision]);
    }
  });

  it('covers every vision type and every pair', () => {
    const n = SYNTAX_TOKENS.length;
    expect(pairwise(palettes.light, SYNTAX_TOKENS)).toHaveLength(
      VISIONS.length * ((n * (n - 1)) / 2),
    );
  });
});

describe('alpha: the old approach really was infeasible (regression record)', () => {
  it('in light, no tint keeps a 4.5:1 comment readable if the comment was solved on bare bg', () => {
    // Before the tint model, syntax was solved on `bg` alone and comments sat at 4.50.
    // Any selection tint then pushed them below 4.5. This documents why backdrops exist.
    const bg = palettes.light.bg.hex;
    const comment = solveContrastColor({ h: 95, C: 0.02, against: bg, target: 4.5 }).hex;
    expect(contrastRatio(comment, bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(comment, bg)).toBeLessThan(4.6);
    expect(
      maxAlphaByte(palettes.light['tint.blue'].hex, bg, [{ text: comment, min: 4.5 }]),
    ).toBeLessThan(10);
  });
});

describe('property: random text specs resolve within gamut and above their minimum', () => {
  it('holds for arbitrary hue/chroma/target', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...VARIANTS),
        fc.double({ min: 0, max: 359.9, noNaN: true }),
        fc.double({ min: 0, max: 0.14, noNaN: true }),
        fc.double({ min: 3, max: 7.5, noNaN: true }),
        (variant, h, C, target) => {
          const bg = palettes[variant].bg.hex;
          const r = solveContrastColor({ h, C, against: bg, target });
          expect(isOklchInGamut(r.ideal)).toBe(true);
          expect(contrastRatio(r.hex, bg)).toBeGreaterThanOrEqual(target);
          // and on the correct side of the background
          const darker = relativeLuminance(parseHex(r.hex)) < relativeLuminance(parseHex(bg));
          expect(darker).toBe(variant === 'light');
        },
      ),
      { numRuns: 200 },
    );
  });
});
