/**
 * Extracts every theme color key of a pinned VS Code version, with its default, from three
 * sources:
 *   1. `registerColor('id', defaults, …)` calls in src/vs (core workbench + editor),
 *   2. the dynamically registered terminal ANSI colors (`ansiColorMap`),
 *   3. `contributes.colors` of the built-in extensions (git, merge-conflict, …).
 *
 * Each default is classified per variant:
 *   literal — a fixed color (e.g. '#007acc'): left alone, it would leak VS Code's palette;
 *   derived — computed from other keys (e.g. transparent(editorForeground, 0.5)): inherits ours;
 *   none    — null: not drawn unless a theme sets it.
 *
 * Usage (needs the VS Code sources unpacked in .cache/vscode-<version>):
 *   node scripts/vscode-keys.ts 1.147.0   →   data/vscode-colors.json
 */
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';

type Kind = 'literal' | 'derived' | 'none';
export interface DefaultInfo {
  readonly kind: Kind;
  readonly expr: string;
  /** For derived defaults: the keys it is computed from. */
  readonly refs?: readonly string[];
}
export interface ColorKey {
  readonly id: string;
  readonly source: string;
  readonly dark: DefaultInfo;
  readonly light: DefaultInfo;
}

const version = process.argv[2] ?? '1.147.0';
const ROOT = join(import.meta.dirname, '..');
const SRC = join(ROOT, '.cache', `vscode-${version}`);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name !== 'test') walk(p, out);
    } else if (p.endsWith('.ts') && !p.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

/** Returns the argument list of a call starting at `open` (index of '('), split at top level. */
function callArgs(text: string, open: number): string[] {
  const args: string[] = [];
  let depth = 0;
  let start = open + 1;
  let quote: string | null = null;
  for (let i = open; i < text.length; i++) {
    const ch = text[i]!;
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    else if (ch === '(' || ch === '{' || ch === '[') depth++;
    else if (ch === ')' || ch === '}' || ch === ']') {
      depth--;
      if (depth === 0) {
        args.push(text.slice(start, i).trim());
        return args;
      }
    } else if (ch === ',' && depth === 1) {
      args.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  return args;
}

/** Top-level `key: value` pairs of an object literal `{ … }`. */
function objectProps(expr: string): Record<string, string> {
  const inner = expr.trim().replace(/^\{/, '').replace(/\}$/, '');
  const parts = callArgs(`(${inner})`, 0);
  const out: Record<string, string> = {};
  for (const p of parts) {
    const m = /^([A-Za-z]+)\s*:\s*([\s\S]*)$/.exec(p);
    if (m) out[m[1]!] = m[2]!.trim();
  }
  return out;
}

const HELPERS = new Set([
  'transparent',
  'lighten',
  'darken',
  'oneOf',
  'lessProminent',
  'ifDefinedThenElse',
  'Color',
  'RGBA',
  'HSLA',
  'new',
  'fromHex',
  'null',
  'undefined',
]);

/** Variable name → color key, for every `const NAME = registerColor('id', …)` (first pass). */
const REGISTERED = new Map<string, string>();

/**
 * Conservative: a default is "derived" only if it references at least one other color and
 * EVERY identifier in it is a registered color variable or a known helper. Anything else
 * (e.g. a local `const base = Color.fromHex('#40C8AE')`) counts as literal.
 */
function classify(expr: string | undefined): DefaultInfo {
  const e = (expr ?? 'null').replace(/\s+/g, ' ').trim();
  if (e === 'null' || e === 'undefined') return { kind: 'none', expr: e };
  const short = e.length > 120 ? e.slice(0, 117) + '…' : e;
  const idents = [...e.replace(/(['"`]).*?\1/g, '').matchAll(/(?<![.\w$])[A-Za-z_$][\w$]*/g)]
    .map((m) => m[0])
    .filter((x) => !HELPERS.has(x));
  if (idents.length === 0) return { kind: 'literal', expr: short };
  const refs = idents.map((x) => REGISTERED.get(x));
  if (refs.some((r) => r === undefined)) return { kind: 'literal', expr: short };
  return { kind: 'derived', expr: short, refs: [...new Set(refs as string[])] };
}

const keys = new Map<string, ColorKey>();
const add = (k: ColorKey): void => {
  if (!keys.has(k.id)) keys.set(k.id, k);
};

const FILES = walk(join(SRC, 'src', 'vs'));
for (const file of FILES) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(
    /const\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*registerColor\(\s*['"]([A-Za-z0-9_.-]+)['"]/g,
  )) {
    REGISTERED.set(m[1]!, m[2]!);
  }
}

// 1. registerColor calls
for (const file of FILES) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/registerColor\(/g)) {
    const args = callArgs(text, m.index + 'registerColor'.length);
    const id = /^['"]([A-Za-z0-9_.-]+)['"]$/.exec(args[0] ?? '')?.[1];
    if (!id) continue; // the function definition itself, or a computed id
    const def = args[1] ?? 'null';
    const source = relative(SRC, file);
    if (def.startsWith('{')) {
      const o = objectProps(def);
      add({ id, source, dark: classify(o.dark), light: classify(o.light) });
    } else {
      const c = classify(def);
      add({ id, source, dark: c, light: c });
    }
  }
  // 2. terminal ANSI colors (registered in a loop from this map)
  for (const m of text.matchAll(
    /'(terminal\.ansi\w+)':\s*\{\s*index:\s*\d+,\s*defaults:\s*(\{[^}]*\})/g,
  )) {
    const o = objectProps(m[2]!);
    add({
      id: m[1]!,
      source: relative(SRC, file),
      dark: classify(o.dark),
      light: classify(o.light),
    });
  }
}

// 3. built-in extensions
for (const ext of readdirSync(join(SRC, 'extensions'))) {
  let pkg: { contributes?: { colors?: { id: string; defaults: Record<string, string | null> }[] } };
  try {
    pkg = JSON.parse(readFileSync(join(SRC, 'extensions', ext, 'package.json'), 'utf8'));
  } catch {
    continue;
  }
  for (const c of pkg.contributes?.colors ?? []) {
    const cls = (v: string | null | undefined): DefaultInfo =>
      v == null
        ? { kind: 'none', expr: 'null' }
        : /^#[0-9a-f]{3,8}$/i.test(v)
          ? { kind: 'literal', expr: v }
          : { kind: 'derived', expr: v, refs: [v] };
    add({
      id: c.id,
      source: `extensions/${ext}/package.json`,
      dark: cls(c.defaults.dark),
      light: cls(c.defaults.light),
    });
  }
}

const sorted = [...keys.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
mkdirSync(join(ROOT, 'data'), { recursive: true });
writeFileSync(
  join(ROOT, 'data', 'vscode-colors.json'),
  JSON.stringify({ vscodeVersion: version, count: sorted.length, colors: sorted }, null, 1) + '\n',
);
const count = (k: Kind, v: 'dark' | 'light'): number =>
  sorted.filter((c) => c[v].kind === k).length;
console.log(
  `VS Code ${version}: ${sorted.length} keys. dark → literal ${count('literal', 'dark')}, derived ${count('derived', 'dark')}, none ${count('none', 'dark')}; ` +
    `light → literal ${count('literal', 'light')}, derived ${count('derived', 'light')}, none ${count('none', 'light')}`,
);

// ── semantic token registry: type → TextMate scopes VS Code probes when a theme has no rule ──
{
  const file = join(SRC, 'src/vs/platform/theme/common/tokenClassificationRegistry.ts');
  const text = readFileSync(file, 'utf8');
  const parseScopes = (expr: string | undefined): string[][] =>
    expr && expr.trim().startsWith('[')
      ? [...expr.matchAll(/\[([^[\]]*)\]/g)].map((m) =>
          [...m[1]!.matchAll(/'([^']+)'/g)].map((s) => s[1]!),
        )
      : [];
  const types: Record<string, string[][]> = {};
  const deprecated: string[] = [];
  const defaults: Record<string, string[][]> = {};
  for (const m of text.matchAll(/\n\tregisterTokenType\(/g)) {
    const args = callArgs(text, m.index + '\n\tregisterTokenType'.length);
    const id = /^'([^']+)'$/.exec(args[0] ?? '')?.[1];
    if (!id) continue;
    types[id] = parseScopes(args[2]);
    if (args[4]) deprecated.push(id);
  }
  for (const m of text.matchAll(/\n\tregisterTokenStyleDefault\(/g)) {
    const args = callArgs(text, m.index + '\n\tregisterTokenStyleDefault'.length);
    const sel = /^'([^']+)'$/.exec(args[0] ?? '')?.[1];
    if (sel) defaults[sel] = parseScopes(args[1]);
  }
  const modifiers = [...text.matchAll(/registry\.registerTokenModifier\('([^']+)'/g)].map(
    (m) => m[1]!,
  );
  writeFileSync(
    join(ROOT, 'data', 'vscode-semantic.json'),
    JSON.stringify({ vscodeVersion: version, types, deprecated, modifiers, defaults }, null, 1) +
      '\n',
  );
  console.log(
    `semantic: ${Object.keys(types).length} types, ${modifiers.length} modifiers, ${Object.keys(defaults).length} defaults`,
  );
}
