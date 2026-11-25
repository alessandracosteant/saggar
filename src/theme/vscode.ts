/**
 * Assembles a VS Code color theme from a resolved palette and a stylistic direction.
 */
import type { Variant } from '../palette/hues.ts';
import { resolvePalette, type Palette } from '../palette/resolve.ts';
import { DIRECTIONS, type Direction, type RoleStyle } from './directions.ts';
import { ROLES, SCOPES, SEMANTIC } from './roles.ts';
import { workbenchColors } from './workbench.ts';

export interface TokenColorRule {
  readonly name: string;
  readonly scope: readonly string[];
  readonly settings: { readonly foreground?: string; readonly fontStyle?: string };
}

export interface SemanticStyle {
  readonly foreground?: string;
  readonly italic?: boolean;
  readonly bold?: boolean;
  readonly underline?: boolean;
  readonly strikethrough?: boolean;
}

export interface VscodeTheme {
  readonly name: string;
  readonly type: 'dark' | 'light';
  readonly semanticHighlighting: boolean;
  readonly colors: Readonly<Record<string, string>>;
  readonly tokenColors: readonly TokenColorRule[];
  readonly semanticTokenColors: Readonly<Record<string, string | SemanticStyle>>;
}

export const THEME_NAME: Record<Variant, string> = { light: 'Saggar Light', dark: 'Saggar Dark' };

export function paletteFor(variant: Variant, d: Direction): Palette {
  void d; // one direction today; the signature keeps room for more
  return resolvePalette(variant);
}

/** TextMate fontStyle string. An explicit '' resets inherited styles (e.g. italic comments). */
function fontStyle(s: RoleStyle): string {
  return [
    s.italic && 'italic',
    s.bold && 'bold',
    s.underline && 'underline',
    s.strikethrough && 'strikethrough',
  ]
    .filter(Boolean)
    .join(' ');
}

export function buildTheme(variant: Variant, directionId: Direction['id']): VscodeTheme {
  const d = DIRECTIONS[directionId];
  const p = paletteFor(variant, d);
  const hex = (s: RoleStyle): string => p.tokens[s.color].hex;
  const tokenColors: TokenColorRule[] = ROLES.map((role) => {
    const s = d.roles[role];
    return {
      name: role,
      scope: SCOPES[role],
      settings: { foreground: hex(s), fontStyle: fontStyle(s) },
    };
  });
  const semanticTokenColors: Record<string, string | SemanticStyle> = {};
  for (const role of ROLES) {
    const s = d.roles[role];
    for (const selector of SEMANTIC[role] ?? []) {
      semanticTokenColors[selector] = {
        foreground: hex(s),
        ...(s.italic ? { italic: true } : {}),
        ...(s.bold ? { bold: true } : {}),
        ...(s.underline ? { underline: true } : {}),
        ...(s.strikethrough ? { strikethrough: true } : {}),
      };
    }
  }
  // Deprecation only strikes through; it must not change any color.
  semanticTokenColors['*.deprecated'] = { strikethrough: true };
  return {
    name: THEME_NAME[variant],
    type: variant,
    semanticHighlighting: true,
    colors: workbenchColors(p, d),
    tokenColors,
    semanticTokenColors,
  };
}

/** Stable serialization: the committed files must be byte-identical to this output. */
export function serializeTheme(t: VscodeTheme): string {
  return JSON.stringify(t, null, 2) + '\n';
}
