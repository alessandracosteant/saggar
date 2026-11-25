import { describe, expect, it } from 'vitest';
import { deltaEOKHex } from '../../src/engine/index.ts';
import { MIN_DELTA_E, simulate, VISIONS } from '../../src/palette/distinguish.ts';
import { VARIANTS } from '../../src/palette/hues.ts';
import type { TokenName } from '../../src/palette/tokens.ts';
import { DIRECTIONS } from '../../src/theme/directions.ts';
import { ROLES } from '../../src/theme/roles.ts';
import { paletteFor } from '../../src/theme/vscode.ts';

/** Every distinct color the direction's syntax roles actually use (quantized hexes). */
function roleColors(dirId: keyof typeof DIRECTIONS): TokenName[] {
  return [...new Set(ROLES.map((r) => DIRECTIONS[dirId].roles[r].color))];
}

function worstPair(variant: 'light' | 'dark', dirId: keyof typeof DIRECTIONS) {
  const p = paletteFor(variant, DIRECTIONS[dirId]);
  const colors = roleColors(dirId);
  let worst = { ratio: Infinity, label: '' };
  for (const v of VISIONS)
    for (let i = 0; i < colors.length; i++)
      for (let j = i + 1; j < colors.length; j++) {
        const a = colors[i]!;
        const b = colors[j]!;
        const dE = deltaEOKHex(simulate(p.tokens[a].hex, v), simulate(p.tokens[b].hex, v));
        const ratio = dE / MIN_DELTA_E[v];
        if (ratio < worst.ratio) worst = { ratio, label: `${v} ${a}–${b} ΔE ${dE.toFixed(4)}` };
      }
  return worst;
}

/**
 * Release gate: every pair of syntax colors used by a direction is at least MIN_DELTA_E apart
 * in every vision, Brettel's tritanopia included (on quantized hexes). A known violation must
 * be written as an explicit `it.fails` — and CI refuses to tag a release while one exists.
 */

describe('syntax distinguishability (ΔE_OK on quantized hex, normal + 3 dichromacies, tritan with 2 models)', () => {
  for (const variant of VARIANTS)
    for (const dirId of Object.keys(DIRECTIONS) as (keyof typeof DIRECTIONS)[]) {
      const name = `${variant}/${dirId}: every used syntax pair ≥ threshold`;
      const body = (): void => {
        const w = worstPair(variant, dirId);
        expect(w.ratio, w.label).toBeGreaterThanOrEqual(1);
      };
      it(name, body);
    }

  it('roles only use colors that take part in the ΔE check (syntax group or fg)', () => {
    for (const d of Object.values(DIRECTIONS)) {
      for (const r of ROLES) expect(d.roles[r].color, `${d.id}.${r}`).toMatch(/^(syntax\.|fg$)/);
    }
  });
});
