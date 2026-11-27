/**
 * Prints the CHANGELOG.md section of a version (default: package.json's), for the GitHub Release.
 * Fails if the section is missing or has no release date (`## [X.Y.Z] — YYYY-MM-DD`).
 *
 *   node scripts/release-notes.ts [version] > release-notes.md
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string };
const version = process.argv[2] ?? pkg.version;
const lines = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8').split('\n');

const start = lines.findIndex((l) => l.startsWith(`## [${version}]`));
if (start < 0) {
  console.error(`CHANGELOG.md has no section for ${version}.`);
  process.exit(1);
}
if (!/ — \d{4}-\d{2}-\d{2}\s*$/.test(lines[start]!)) {
  console.error(`CHANGELOG.md: "${lines[start]}" needs a release date (— YYYY-MM-DD).`);
  process.exit(1);
}
let end = lines.findIndex((l, i) => i > start && l.startsWith('## ['));
if (end < 0) end = lines.length;
console.log(
  lines
    .slice(start + 1, end)
    .join('\n')
    .trim(),
);
