import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { VARIANTS } from '../src/palette/hues.ts';
import { resolvePalette } from '../src/palette/resolve.ts';
import { buildTheme, serializeTheme } from '../src/theme/vscode.ts';

const ROOT = join(import.meta.dirname, '..');

describe('generated theme files', () => {
  for (const variant of VARIANTS) {
    it(`themes/saggar-${variant}.json is exactly the generator output (run \`npm run build\`)`, () => {
      const committed = readFileSync(join(ROOT, 'themes', `saggar-${variant}.json`), 'utf8');
      expect(committed).toBe(serializeTheme(buildTheme(resolvePalette(variant), variant)));
    });
  }

  it('package.json contributes both themes with the right uiTheme', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      contributes: { themes: { label: string; uiTheme: string; path: string }[] };
    };
    expect(pkg.contributes.themes).toEqual([
      { label: 'Saggar Dark', uiTheme: 'vs-dark', path: './themes/saggar-dark.json' },
      { label: 'Saggar Light', uiTheme: 'vs', path: './themes/saggar-light.json' },
    ]);
  });
});
