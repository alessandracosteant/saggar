/**
 * Coverage of VS Code's color keys (pinned version in data/vscode-colors.json).
 *
 *   covered   — set by the theme
 *   inherits  — not set; default derived (transitively) only from keys we set or other
 *               inheriting keys, so it follows our palette
 *   none      — not set; default is null (not drawn)
 *   justified — not set although the default is literal; reason in LEFT_AT_DEFAULT
 *   LEAK      — not set, literal default (directly or through a chain of derived keys)
 *               and no reason: a VS Code color would leak into the theme
 *   unknown   — set by the theme but not a key of this VS Code version (typo or removed key)
 */
import data from '../../data/vscode-colors.json' with { type: 'json' };

export interface DefaultInfo {
  readonly kind: 'literal' | 'derived' | 'none';
  readonly expr: string;
  readonly refs?: readonly string[];
}
export interface ColorKey {
  readonly id: string;
  readonly source: string;
  readonly dark: DefaultInfo;
  readonly light: DefaultInfo;
}

export const VSCODE_VERSION: string = data.vscodeVersion;
export const COLOR_KEYS = data.colors as readonly ColorKey[];

/**
 * Keys deliberately left at their literal default, with the reason. Patterns match key ids.
 * Every entry is a decision, reviewed at each VS Code bump.
 */
export const LEFT_AT_DEFAULT: readonly { readonly pattern: RegExp; readonly reason: string }[] = [
  // Empty: every literal-default key of the pinned VS Code version is set by the theme.
];

export type Status = 'covered' | 'inherits' | 'none' | 'justified' | 'LEAK';

export interface CoverageResult {
  readonly variant: 'dark' | 'light';
  readonly status: ReadonlyMap<string, Status>;
  readonly reasons: ReadonlyMap<string, string>;
  readonly unknown: readonly string[];
  /** For a LEAK through derivation: the chain to the uncovered literal. */
  readonly leakVia: ReadonlyMap<string, string>;
}

export function coverage(
  themeColors: Readonly<Record<string, string>>,
  variant: 'dark' | 'light',
): CoverageResult {
  const byId = new Map(COLOR_KEYS.map((k) => [k.id, k]));
  const status = new Map<string, Status>();
  const reasons = new Map<string, string>();
  const leakVia = new Map<string, string>();
  const justify = (id: string): string | undefined =>
    LEFT_AT_DEFAULT.find((j) => j.pattern.test(id))?.reason;

  const visit = (id: string, stack: string[]): Status => {
    const known = status.get(id);
    if (known) return known;
    if (id in themeColors) {
      status.set(id, 'covered');
      return 'covered';
    }
    const k = byId.get(id);
    if (!k) {
      // A reference to a key not in the list (should not happen); be conservative.
      status.set(id, 'LEAK');
      leakVia.set(id, 'unknown reference');
      return 'LEAK';
    }
    const def = k[variant];
    let s: Status;
    if (def.kind === 'none') s = 'none';
    else if (def.kind === 'literal') s = justify(id) ? 'justified' : 'LEAK';
    else {
      if (stack.includes(id)) return 'inherits'; // cycle guard
      const results = (def.refs ?? []).map((r) => [r, visit(r, [...stack, id])] as const);
      const bad = results.find(([, st]) => st === 'LEAK');
      if (bad) {
        s = justify(id) ? 'justified' : 'LEAK';
        if (s === 'LEAK')
          leakVia.set(id, `${bad[0]}${leakVia.has(bad[0]) ? ' → ' + leakVia.get(bad[0]) : ''}`);
      } else s = 'inherits';
    }
    if (s === 'justified') reasons.set(id, justify(id)!);
    status.set(id, s);
    return s;
  };

  for (const k of COLOR_KEYS) visit(k.id, []);
  const unknown = Object.keys(themeColors).filter((id) => !byId.has(id));
  return { variant, status, reasons, unknown, leakVia };
}
