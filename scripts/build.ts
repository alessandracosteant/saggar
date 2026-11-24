/**
 * Generates themes/*.json from the token specifications. These files are NEVER edited by hand;
 * test/generated.test.ts fails if the committed files differ from this output.
 *
 *   npm run build
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VARIANTS } from '../src/palette/hues.ts';
import { resolvePalette } from '../src/palette/resolve.ts';
import { buildTheme, serializeTheme } from '../src/theme/vscode.ts';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const themePath = (variant: string): string =>
  join(ROOT, 'themes', `saggar-${variant}.json`);

for (const variant of VARIANTS) {
  const file = themePath(variant);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, serializeTheme(buildTheme(resolvePalette(variant), variant)));
  console.log(`wrote ${file}`);
}
