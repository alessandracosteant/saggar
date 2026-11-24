/**
 * Release gate: a tagged release may not carry known failures.
 * Fails if any test file declares an expected failure (`it.fails`, `test.fails`, `.fails(`)
 * or a non-empty KNOWN_INFEASIBLE set.
 *
 *   npm run gate        (CI runs it on every v* tag)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const files: string[] = [];
const walk = (dir: string): void => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.ts')) files.push(p);
  }
};
walk(join(ROOT, 'test'));

const problems: string[] = [];
for (const f of files) {
  readFileSync(f, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      const where = `${relative(ROOT, f)}:${i + 1}`;
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return; // comments may mention it.fails
      if (/\b(it|test)\.fails\b|\.fails\(/.test(line)) problems.push(`${where}: expected failure`);
      const m = /KNOWN_INFEASIBLE\s*=\s*new Set\(\[([^\]]*)\]/.exec(line);
      if (m && m[1]!.trim()) problems.push(`${where}: KNOWN_INFEASIBLE = [${m[1]!.trim()}]`);
    });
}
if (problems.length) {
  console.error('Release gate: known failures must be fixed before tagging a release:');
  for (const p of problems) console.error('  ' + p);
  process.exitCode = 1;
} else {
  console.log('Release gate: no known failures.');
}
