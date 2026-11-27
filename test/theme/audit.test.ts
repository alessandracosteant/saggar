import { describe, expect, it } from 'vitest';
import { auditDistinguishability, auditPairs, auditTints } from '../../src/theme/audit.ts';
import { buildTheme, THEME_FILES } from '../../src/theme/vscode.ts';

describe.each(THEME_FILES)('independent audit of $label', (f) => {
  const theme = buildTheme(f.variant, f.direction);

  it('every non-exempt text/background pair meets its threshold', () => {
    const failed = auditPairs(theme)
      .filter((p) => !p.pass)
      .map((p) => `${p.fg} on ${p.bg}: ${p.contrast.toFixed(2)} < ${p.min}`);
    expect(failed).toEqual([]);
  });

  it('checks a substantial number of pairs of every kind', () => {
    const pairs = auditPairs(theme);
    for (const kind of ['text', 'non-text', 'syntax'] as const) {
      expect(pairs.filter((p) => p.kind === kind).length, kind).toBeGreaterThan(40);
    }
  });

  it('syntax colors are distinguishable in every vision', () => {
    const bad = auditDistinguishability(theme)
      .cells.filter((c) => c.deltaE < c.min)
      .map((c) => `${c.vision} ${c.a}–${c.b}: ${c.deltaE.toFixed(3)}`);
    expect(bad).toEqual([]);
  });

  it('editor tints are visible in every vision', () => {
    for (const t of auditTints(theme))
      expect(t.deltaE, `${t.key} ${t.vision}`).toBeGreaterThanOrEqual(0.015);
  });
});
