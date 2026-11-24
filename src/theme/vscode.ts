/**
 * Maps a resolved palette onto a VS Code color theme.
 *
 * Phase 1 scope: a minimal but valid theme (core workbench keys + a provisional syntax
 * mapping), enough to load it with F5. Phase 2 extends `colors` to the full key list and
 * assigns the syntax roles deliberately.
 */
import type { Variant } from '../palette/hues.ts';
import type { Palette } from '../palette/resolve.ts';

export interface VscodeTheme {
  readonly name: string;
  readonly type: 'dark' | 'light';
  readonly semanticHighlighting: boolean;
  readonly colors: Readonly<Record<string, string>>;
  readonly tokenColors: readonly {
    readonly name: string;
    readonly scope: readonly string[];
    readonly settings: { readonly foreground?: string; readonly fontStyle?: string };
  }[];
  readonly semanticTokenColors: Readonly<Record<string, string>>;
}

export const THEME_NAME: Record<Variant, string> = { light: 'Saggar Light', dark: 'Saggar Dark' };

export function buildTheme(p: Palette, variant: Variant): VscodeTheme {
  const c = (name: keyof Palette): string => p[name].hex;
  return {
    name: THEME_NAME[variant],
    type: variant,
    semanticHighlighting: true,
    colors: {
      foreground: c('fg'),
      descriptionForeground: c('fg.muted'),
      errorForeground: c('error'),
      focusBorder: c('focus'),
      'widget.border': c('border'),
      'textLink.foreground': c('accent.fg'),

      'editor.background': c('bg'),
      'editor.foreground': c('fg'),
      'editorCursor.foreground': c('focus'),
      'editor.selectionBackground': c('selection'),
      'editor.lineHighlightBackground': c('line.highlight'),
      'editorLineNumber.foreground': c('fg.muted'),
      'editorLineNumber.activeForeground': c('fg'),
      'editorError.foreground': c('error'),
      'editorWarning.foreground': c('warning'),
      'editorInfo.foreground': c('info'),
      'editorWidget.background': c('bg.raised'),
      'editorWidget.border': c('border'),

      'sideBar.background': c('bg.sunken'),
      'sideBar.foreground': c('fg'),
      'sideBar.border': c('border'),
      'activityBar.background': c('bg.sunken'),
      'activityBar.foreground': c('fg'),
      'activityBar.inactiveForeground': c('fg.muted'),
      'activityBar.border': c('border'),
      'statusBar.background': c('bg.sunken'),
      'statusBar.foreground': c('fg.muted'),
      'statusBar.border': c('border'),
      'titleBar.activeBackground': c('bg.sunken'),
      'titleBar.activeForeground': c('fg'),
      'panel.background': c('bg.sunken'),
      'panel.border': c('border'),
      'tab.activeBackground': c('bg'),
      'tab.activeForeground': c('fg'),
      'tab.inactiveBackground': c('bg.sunken'),
      'tab.inactiveForeground': c('fg.muted'),
      'tab.border': c('border'),
      'editorGroupHeader.tabsBackground': c('bg.sunken'),
    },
    // Provisional role mapping — Phase 2 proposes the final one (clay is reserved for 1–2 roles).
    tokenColors: [
      {
        name: 'Comment',
        scope: ['comment', 'punctuation.definition.comment'],
        settings: { foreground: c('syntax.comment') },
      },
      { name: 'String', scope: ['string'], settings: { foreground: c('syntax.sage') } },
      {
        name: 'Keyword',
        scope: ['keyword', 'storage.type', 'storage.modifier'],
        settings: { foreground: c('syntax.blue') },
      },
      {
        name: 'Function',
        scope: ['entity.name.function', 'support.function'],
        settings: { foreground: c('syntax.clay') },
      },
      {
        name: 'Constant',
        scope: ['constant.numeric', 'constant.language'],
        settings: { foreground: c('syntax.ochre') },
      },
      {
        name: 'Type',
        scope: ['entity.name.type', 'support.type', 'entity.name.class'],
        settings: { foreground: c('syntax.teal') },
      },
      {
        name: 'Parameter',
        scope: ['variable.parameter'],
        settings: { foreground: c('syntax.plum') },
      },
    ],
    semanticTokenColors: {
      function: c('syntax.clay'),
      method: c('syntax.clay'),
      type: c('syntax.teal'),
      class: c('syntax.teal'),
      parameter: c('syntax.plum'),
      number: c('syntax.ochre'),
      keyword: c('syntax.blue'),
      string: c('syntax.sage'),
      comment: c('syntax.comment'),
    },
  };
}

/** Stable serialization: the committed files must be byte-identical to this output. */
export function serializeTheme(t: VscodeTheme): string {
  return JSON.stringify(t, null, 2) + '\n';
}
