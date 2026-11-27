/**
 * Generates themes/*.json from the token specifications: one file per direction × variant
 * (THEME_FILES). These files are NEVER edited by hand; test/theme/theme.test.ts fails if the
 * committed files differ from this output.
 *
 *   npm run build
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildTheme, serializeTheme, THEME_FILES } from '../src/theme/vscode.ts';

const ROOT = join(import.meta.dirname, '..');
for (const f of THEME_FILES) {
  const file = join(ROOT, f.path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, serializeTheme(buildTheme(f.variant, f.direction)));
  console.log(`wrote ${f.path}`);
}
