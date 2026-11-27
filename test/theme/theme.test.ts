import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { coverage } from '../../src/theme/coverage.ts';
import { DIRECTIONS } from '../../src/theme/directions.ts';
import { ROLES, type Role } from '../../src/theme/roles.ts';
import { buildTheme, serializeTheme, THEME_FILES } from '../../src/theme/vscode.ts';

const ROOT = join(import.meta.dirname, '..', '..');

describe('generated theme files', () => {
  for (const f of THEME_FILES) {
    it(`${f.path} is exactly the generator output (run \`npm run build\`)`, () => {
      const committed = readFileSync(join(ROOT, f.path), 'utf8');
      expect(committed).toBe(serializeTheme(buildTheme(f.variant, f.direction)));
    });

    it(`${f.label}: no VS Code literal color leaks through, no unknown keys`, () => {
      const r = coverage(buildTheme(f.variant, f.direction).colors, f.variant);
      const leaks = [...r.status].filter(([, s]) => s === 'LEAK').map(([id]) => id);
      expect(leaks).toEqual([]);
      expect(r.unknown).toEqual([]);
    });
  }

  it('package.json contributes both themes with the right uiTheme', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      contributes: { themes: { label: string; uiTheme: string; path: string }[] };
    };
    expect(pkg.contributes.themes).toEqual(
      THEME_FILES.map(({ label, uiTheme, path }) => ({ label, uiTheme, path })),
    );
  });
});

describe('design rules', () => {
  /** Markup emphasis is typographic by definition; everything else must not rely on italic. */
  const TYPOGRAPHIC: readonly Role[] = ['emphasis', 'strong'];

  it('italic is never the only difference between two code roles', () => {
    for (const d of Object.values(DIRECTIONS)) {
      const code = ROLES.filter((r) => !TYPOGRAPHIC.includes(r));
      for (const a of code)
        for (const b of code) {
          if (a >= b) continue;
          const x = d.roles[a];
          const y = d.roles[b];
          const sameExceptItalic =
            x.color === y.color &&
            !!x.bold === !!y.bold &&
            !!x.underline === !!y.underline &&
            !!x.strikethrough === !!y.strikethrough;
          if (sameExceptItalic) expect(!!x.italic, `${d.id}: ${a} vs ${b}`).toBe(!!y.italic);
        }
    }
  });

  it('clay is precious (where the direction says so): declarations and headings only', () => {
    for (const d of Object.values(DIRECTIONS).filter((x) => x.preciousClay)) {
      const clay = ROLES.filter((r) => d.roles[r].color === 'syntax.clay');
      expect(
        clay.filter((r) => !['invalid', 'deleted'].includes(r)),
        d.id,
      ).toEqual(['declaration', 'heading']);
    }
  });

  it('syntax uses at most 5 hues (plus neutral)', () => {
    for (const d of Object.values(DIRECTIONS)) {
      const hues = new Set(
        ROLES.map((r) => d.roles[r].color).filter(
          (c) => c.startsWith('syntax.') && c !== 'syntax.comment',
        ),
      );
      expect(hues.size, d.id).toBeLessThanOrEqual(5);
    }
  });
});
