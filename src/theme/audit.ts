/**
 * Independent audit of a GENERATED theme file. It does not trust the resolver: it reads the
 * theme JSON, rebuilds text/background pairs from the theme's own keys, composites translucent
 * backgrounds (worst case over rounding) and recomputes every contrast and ΔE from scratch.
 */
import {
  bytesToHex,
  compositeStack,
  contrastRatio,
  deltaEOKHex,
  floorCeilCandidates,
  simulateHex,
  type Deficiency,
} from '../engine/index.ts';
import { MIN_DELTA_E, VISIONS, type Vision } from '../palette/distinguish.ts';
import type { VscodeTheme } from './vscode.ts';

export interface PairResult {
  readonly fg: string;
  readonly bg: string;
  readonly fgHex: string;
  /** Opaque background actually displayed (worst rounding for translucent ones). */
  readonly bgHex: string;
  readonly contrast: number;
  readonly min: number;
  readonly kind: 'text' | 'primary text' | 'non-text' | 'syntax';
  readonly exempt?: string;
  readonly pass: boolean;
}

/** Text whose contrast WCAG does not regulate (inactive/disabled components). */
export const EXEMPT: Readonly<Record<string, string>> = {
  disabledForeground: 'WCAG 1.4.3: text of inactive (disabled) UI components',
};

const PRIMARY = new Set(['foreground', 'editor.foreground', 'terminal.foreground']);

/**
 * "…Foreground" keys that are icons, gutter/ruler marks or chart strokes — non-text indicators
 * (3:1, WCAG 1.4.11), not text.
 */
const NON_TEXT_KEY =
  /Icon|icon|[Cc]ursor|[Gg]utter|Ruler|ruler|minimap|scmGraph|^charts?\.|Indicator|commentRange|[Bb]reakpoint|lightBulb|LightBulb|^debugView\.valueChanged/;

/** Where "…Foreground" keys without a matching background are drawn. */
const CONTAINER_OF: readonly [RegExp, string][] = [
  [/^gitDecoration\./, 'sideBar.background'],
  [/^debugTokenExpression\.|^debugIcon\./, 'sideBar.background'],
  [/^symbolIcon\./, 'editorSuggestWidget.background'],
  [
    /^(editor|editorLineNumber|editorActiveLineNumber|editorCodeLens|editorInlayHint|editorGhostText|editorLink|editorError|editorWarning|editorInfo|editorHint)\b/,
    'editor.background',
  ],
  [/^(breadcrumb|pickerGroup)\./, 'editor.background'],
  [/^terminal/, 'terminal.background'],
  [/^(statusBar|statusBarItem)\./, 'statusBar.background'],
  [/^(testing|charts?|scmGraph|extensionIcon|mcpIcon|settings|chat|agent)/, 'sideBar.background'],
  [
    /^(notifications|notificationsErrorIcon|notificationsWarningIcon|notificationsInfoIcon)/,
    'notifications.background',
  ],
  [
    /^(descriptionForeground|errorForeground|foreground|disabledForeground|icon\.foreground|textLink|textPreformat)/,
    'sideBar.background',
  ],
];

/** Where a translucent background is drawn, by key prefix (first match wins). */
const BASE_OF: readonly [RegExp, string][] = [
  [/^list\.|^tree\.|^listFilterWidget/, 'sideBar.background'],
  [/^statusBarItem\./, 'statusBar.background'],
  [/^menu\./, 'menu.background'],
  [/^quickInputList\./, 'quickInput.background'],
  [/^editorSuggestWidget\./, 'editorSuggestWidget.background'],
  [/^peekViewResult\./, 'peekViewResult.background'],
  [/^terminal\./, 'terminal.background'],
  [/^(activityBar|activityBarTop)\./, 'activityBar.background'],
  [/^tab\.|^modernEditorTab\./, 'editorGroupHeader.tabsBackground'],
  [/^panel/, 'panel.background'],
  [/^sideBar/, 'sideBar.background'],
  [/^notification/, 'notifications.background'],
];

/** Non-text indicators that must reach 3:1 against what they sit on (WCAG 1.4.11). */
const NON_TEXT: readonly [fg: string, bg: string][] = [
  ['editorCursor.foreground', 'editor.background'],
  ['focusBorder', 'editor.background'],
  ['focusBorder', 'sideBar.background'],
  ['focusBorder', 'editorWidget.background'],
  ['input.border', 'input.background'],
  ['dropdown.border', 'dropdown.background'],
  ['checkbox.border', 'sideBar.background'],
  ['tab.activeBorderTop', 'tab.activeBackground'],
  ['activityBar.activeBorder', 'activityBar.background'],
  ['editor.findMatchBorder', 'editor.background'],
  ['editorError.foreground', 'editor.background'],
  ['editorWarning.foreground', 'editor.background'],
  ['editorInfo.foreground', 'editor.background'],
  ['editorGutter.addedBackground', 'editorGutter.background'],
  ['editorGutter.modifiedBackground', 'editorGutter.background'],
  ['editorGutter.deletedBackground', 'editorGutter.background'],
  ['button.background', 'sideBar.background'],
];

/** Editor backgrounds code is drawn on (translucent ones are composited on editor.background). */
export const CODE_BACKGROUNDS = [
  'editor.background',
  'editor.selectionBackground',
  'editor.lineHighlightBackground',
  'editor.findMatchBackground',
  'editor.findMatchHighlightBackground',
  'diffEditor.insertedTextBackground',
  'diffEditor.removedTextBackground',
  'editor.wordHighlightBackground',
  'editor.wordHighlightStrongBackground',
  'editorWidget.background',
  'peekViewEditor.background',
] as const;

/** Every rounding of `hex` composited over its base (just [hex] when opaque). */
function displayed(colors: Readonly<Record<string, string>>, key: string, base?: string): string[] {
  const hex = colors[key];
  if (!hex) return [];
  if (hex.length === 7) return [hex];
  const under =
    base ??
    BASE_OF.find(([re]) => re.test(key))?.[1] ??
    (colors['editor.background'] ? 'editor.background' : undefined);
  const baseHex = under ? colors[under] : undefined;
  if (!baseHex || baseHex.length !== 7) return [];
  const mixed = compositeStack(baseHex, [
    { hex: hex.slice(0, 7), alphaByte: parseInt(hex.slice(7, 9), 16) },
  ]);
  return floorCeilCandidates(mixed).map(bytesToHex);
}

function worstPair(fgHex: string, bgs: string[]): { contrast: number; bg: string } {
  let worst = { contrast: Infinity, bg: '' };
  for (const b of bgs) {
    const c = contrastRatio(fgHex, b);
    if (c < worst.contrast) worst = { contrast: c, bg: b };
  }
  return worst;
}

export function auditPairs(theme: VscodeTheme): PairResult[] {
  const c = theme.colors;
  const out: PairResult[] = [];
  // 1. UI text: X.foreground ↔ X.background, xForeground ↔ xBackground.
  for (const fg of Object.keys(c).sort()) {
    if (!/(^|\.)foreground$|Foreground$/.test(fg)) continue;
    const bgKey = fg.replace(/foreground$/, 'background').replace(/Foreground$/, 'Background');
    const container = CONTAINER_OF.find(([re]) => re.test(fg))?.[1];
    const bgKeys = [bgKey, fg.replace(/\.[^.]*$/, '.background'), container].filter(
      (k): k is string => !!k && k !== fg && !!c[k],
    );
    const fgHex = c[fg]!;
    if (fgHex.length !== 7 || bgKeys.length === 0) continue;
    const bgs = displayed(c, bgKeys[0]!);
    if (bgs.length === 0) continue;
    const w = worstPair(fgHex, bgs);
    const nonText = NON_TEXT_KEY.test(fg);
    const min = PRIMARY.has(fg) ? 7 : nonText ? 3 : 4.5;
    const exempt = EXEMPT[fg];
    out.push({
      fg,
      bg: bgKeys[0]!,
      fgHex,
      bgHex: w.bg,
      contrast: w.contrast,
      min,
      kind: PRIMARY.has(fg) ? 'primary text' : nonText ? 'non-text' : 'text',
      ...(exempt ? { exempt } : {}),
      pass: !!exempt || w.contrast >= min,
    });
  }
  // 2. Non-text indicators.
  for (const [fg, bg] of NON_TEXT) {
    const fgHex = c[fg];
    const bgs = displayed(c, bg);
    if (!fgHex || fgHex.length !== 7 || bgs.length === 0) continue;
    const w = worstPair(fgHex, bgs);
    out.push({
      fg,
      bg,
      fgHex,
      bgHex: w.bg,
      contrast: w.contrast,
      min: 3,
      kind: 'non-text',
      pass: w.contrast >= 3,
    });
  }
  // 3. Syntax: every TextMate foreground on every code background (composited on the editor).
  const syntax = new Map<string, string>();
  for (const r of theme.tokenColors)
    if (r.settings.foreground) syntax.set(r.settings.foreground.toUpperCase(), r.name);
  for (const bg of CODE_BACKGROUNDS) {
    const bgs = displayed(c, bg, 'editor.background');
    if (bgs.length === 0) continue;
    for (const [hex, name] of syntax) {
      const w = worstPair(hex, bgs);
      out.push({
        fg: `syntax:${name}`,
        bg,
        fgHex: hex,
        bgHex: w.bg,
        contrast: w.contrast,
        min: 4.5,
        kind: 'syntax',
        pass: w.contrast >= 4.5,
      });
    }
  }
  return out;
}

export interface DeltaCell {
  readonly a: string;
  readonly b: string;
  readonly vision: Vision;
  readonly deltaE: number;
  readonly min: number;
}

/** Pairwise ΔE_OK between the distinct syntax foregrounds, per vision. */
export function auditDistinguishability(theme: VscodeTheme): {
  colors: string[];
  names: string[];
  cells: DeltaCell[];
} {
  const byHex = new Map<string, string[]>();
  for (const r of theme.tokenColors) {
    const hex = r.settings.foreground?.toUpperCase();
    if (!hex) continue;
    byHex.set(hex, [...(byHex.get(hex) ?? []), r.name]);
  }
  const colors = [...byHex.keys()];
  const names = colors.map(
    (h) => byHex.get(h)!.slice(0, 3).join('/') + (byHex.get(h)!.length > 3 ? '/…' : ''),
  );
  const cells: DeltaCell[] = [];
  const sim = (hex: string, v: Vision): string =>
    v === 'normal' ? hex : simulateHex(hex, v as Deficiency);
  for (const v of VISIONS)
    for (let i = 0; i < colors.length; i++)
      for (let j = i + 1; j < colors.length; j++) {
        cells.push({
          a: colors[i]!,
          b: colors[j]!,
          vision: v,
          deltaE: deltaEOKHex(sim(colors[i]!, v), sim(colors[j]!, v)),
          min: MIN_DELTA_E[v],
        });
      }
  return { colors, names, cells };
}

/** Visibility of the editor tints in every vision. */
export function auditTints(theme: VscodeTheme): { key: string; vision: Vision; deltaE: number }[] {
  const c = theme.colors;
  const base = c['editor.background']!;
  const out: { key: string; vision: Vision; deltaE: number }[] = [];
  for (const key of [
    'editor.selectionBackground',
    'editor.findMatchBackground',
    'diffEditor.insertedTextBackground',
    'diffEditor.removedTextBackground',
    'editor.lineHighlightBackground',
  ]) {
    const shown = displayed(c, key, 'editor.background');
    if (shown.length === 0 || shown.every((h) => h === base)) continue;
    for (const v of VISIONS) {
      const sim = (hex: string): string =>
        v === 'normal' ? hex : simulateHex(hex, v as Deficiency);
      out.push({
        key,
        vision: v,
        deltaE: Math.min(...shown.map((h) => deltaEOKHex(sim(h), sim(base)))),
      });
    }
  }
  return out;
}
