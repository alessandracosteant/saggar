/**
 * Semantic ↔ TextMate coherence: when a language server starts, a token's color must not jump.
 *
 * For every standard semantic token type of the pinned VS Code version × common modifier sets,
 * compare:
 *   - the color VS Code gives it from our `semanticTokenColors` (VS Code's own scoring:
 *     100 for the type, +100 per modifier, later rule wins ties; if no rule sets a foreground,
 *     VS Code falls back to its registered TextMate scopes), and
 *   - the color our `tokenColors` give to the TextMate scope a grammar puts on that token.
 * TextMate matching uses vscode-textmate (Shiki's port of VS Code's engine), not our own code.
 */
import { Theme } from '@shikijs/vscode-textmate';
import { describe, expect, it } from 'vitest';
import semantic from '../../data/vscode-semantic.json' with { type: 'json' };
import { VARIANTS } from '../../src/palette/hues.ts';
import { DEFAULT_DIRECTION } from '../../src/theme/directions.ts';
import { buildTheme, type SemanticStyle, type VscodeTheme } from '../../src/theme/vscode.ts';

const TYPES = semantic.types as Record<string, string[][]>;
const DEFAULTS = semantic.defaults as Record<string, string[][]>;
const MODIFIER_SETS: string[][] = [
  [],
  ['declaration'],
  ['readonly'],
  ['defaultLibrary'],
  ['defaultLibrary', 'readonly'],
  ['static'],
  ['async'],
];

/**
 * The TextMate scope stack a grammar gives a DECLARED name. VS Code's own fallback for
 * `function` is plain `entity.name.function`, which grammars also put on calls; declarations
 * are only recognizable by context.
 */
const DECLARATION_CONTEXT: Record<string, string[]> = {
  function: ['meta.definition.function', 'entity.name.function'],
  method: ['meta.definition.method', 'entity.name.function'],
  class: ['entity.name.type.class'],
  interface: ['entity.name.type.interface'],
  enum: ['entity.name.type.enum'],
  struct: ['entity.name.type.struct'],
  type: ['entity.name.type.alias'],
};

/**
 * Scopes grammars put on USES of these types. VS Code's fallback (entity.name.type.class, …) is
 * what grammars reserve for DECLARED names, so it is not the TextMate equivalent of a use.
 */
const USE_SCOPE: Record<string, string[]> = {
  class: ['entity.name.type'],
  interface: ['entity.name.type'],
  enum: ['entity.name.type'],
  struct: ['entity.name.type'],
};

/** Documented, intentional differences (key: "type" or "type.mod1.mod2"). Keep empty if possible. */
const DOCUMENTED_DIFFERENCES: Record<string, string> = {};

class Stack {
  parent: Stack | null;
  scopeName: string;
  constructor(parent: Stack | null, scopeName: string) {
    this.parent = parent;
    this.scopeName = scopeName;
  }
  getSegments(): string[] {
    return this.parent ? [...this.parent.getSegments(), this.scopeName] : [this.scopeName];
  }
}

const SENTINEL = '#000000'; // no rule matched (no tokenColors entry uses pure black)

function textmate(t: VscodeTheme) {
  const theme = Theme.createFromRawTheme({
    name: 'saggar',
    settings: t.tokenColors.map((r) => ({ scope: [...r.scope], settings: r.settings })),
  });
  /** Foreground for a scope stack, or undefined if no rule matches. */
  return (scopes: string[]): string | undefined => {
    let st: Stack | null = null;
    for (const s of scopes) st = new Stack(st, s);
    const a = theme.match(st as never);
    const color = a ? theme.getColorMap()[a.foregroundId]?.toUpperCase() : undefined;
    return color === SENTINEL ? undefined : color;
  };
}

/** VS Code's selector score (tokenClassificationRegistry.ts), without languages or supertypes. */
function score(selector: string, type: string, mods: string[]): number {
  const [selType, ...selMods] = selector.split('.');
  if (selMods.some((m) => !mods.includes(m))) return -1;
  if (selType !== '*' && selType !== type) return -1;
  return (selType === '*' ? 0 : 100) + 100 * selMods.length;
}

function semanticForeground(
  t: VscodeTheme,
  tm: (s: string[]) => string | undefined,
  type: string,
  mods: string[],
): string {
  let best = -1;
  let fg: string | undefined;
  for (const [sel, style] of Object.entries(t.semanticTokenColors)) {
    const f = typeof style === 'string' ? style : (style as SemanticStyle).foreground;
    const s = score(sel, type, mods);
    if (s >= 0 && f && s >= best) {
      best = s;
      fg = f;
    }
  }
  if (fg) return fg.toUpperCase();
  // Fallback: VS Code probes the registered TextMate scopes of the best default rule.
  const candidates = [[type, TYPES[type] ?? []] as const, ...Object.entries(DEFAULTS)];
  let bestDefault = -1;
  for (const [sel, probes] of candidates) {
    const s = score(sel, type, mods);
    if (s < 0) continue;
    for (const probe of probes) {
      const c = tm(probe);
      if (c && s >= bestDefault) {
        bestDefault = s;
        fg = c;
        break;
      }
    }
  }
  return (fg ?? t.colors['editor.foreground']!).toUpperCase();
}

function textmateEquivalent(type: string, mods: string[]): string[] {
  if (mods.includes('declaration') && DECLARATION_CONTEXT[type]) return DECLARATION_CONTEXT[type];
  if (USE_SCOPE[type]) return USE_SCOPE[type];
  let best = -1;
  let probe = TYPES[type]?.[0] ?? [];
  for (const [sel, probes] of Object.entries(DEFAULTS)) {
    const s = score(sel, type, mods);
    if (s > best && probes[0]) {
      best = s;
      probe = probes[0];
    }
  }
  return probe;
}

describe.each(VARIANTS)('semantic tokens agree with TextMate (%s)', (variant) => {
  const t = buildTheme(variant, DEFAULT_DIRECTION);
  const tm = textmate(t);
  const types = Object.keys(TYPES).filter(
    (k) => !semantic.deprecated.includes(k) && (TYPES[k]?.length ?? 0) > 0,
  );

  it('covers the standard types of the pinned VS Code version', () => {
    expect(types.length).toBeGreaterThanOrEqual(20);
  });

  it('no color jump when the language server starts', () => {
    const jumps: string[] = [];
    for (const type of types)
      for (const mods of MODIFIER_SETS) {
        const key = [type, ...mods].join('.');
        const sem = semanticForeground(t, tm, type, mods);
        const scopes = textmateEquivalent(type, mods);
        const txt = (tm(scopes) ?? t.colors['editor.foreground']!).toUpperCase();
        if (sem !== txt && !DOCUMENTED_DIFFERENCES[key]) {
          jumps.push(`${key}: semantic ${sem} ≠ TextMate ${txt} (${scopes.join(' ')})`);
        }
      }
    expect(jumps).toEqual([]);
  });

  it('declarations use the semantic `declaration` modifier as well as TextMate context', () => {
    for (const sel of ['function.declaration', 'method.declaration', 'class.declaration']) {
      expect(Object.keys(t.semanticTokenColors), sel).toContain(sel);
    }
  });
});
