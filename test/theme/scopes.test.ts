import { createHighlighter, type ThemeRegistrationRaw } from 'shiki';
import { describe, expect, it } from 'vitest';
import { DIRECTION_IDS, DIRECTIONS } from '../../src/theme/directions.ts';
import { buildTheme, paletteFor } from '../../src/theme/vscode.ts';

/**
 * End-to-end check of TextMate scope resolution with the real grammars (Shiki uses the same
 * vscode-textmate engine as VS Code): declarations get clay; calls and uses must not.
 * `used` words are looked up in the LAST line of the snippet.
 */
const CASES: [lang: string, code: string, declared: string[], used: string[]][] = [
  [
    'typescript',
    'export class Resolver {}\ntype Alias = Resolver;\nfunction foo() { bar(); return new Resolver(); }',
    ['Resolver', 'Alias', 'foo'],
    ['bar', 'Resolver'],
  ],
  [
    'python',
    'class Oklch:\n    pass\ndef contrast(y):\n    return Oklch(helper(y))',
    ['Oklch', 'contrast'],
    ['Oklch', 'helper'],
  ],
  [
    'rust',
    'pub struct Px;\npub fn bisect() {}\nfn main() { let p: Px = Px; bisect(); }',
    ['Px', 'bisect'],
    ['bisect'],
  ],
  [
    'javascript',
    'class Swatch {}\nfunction paint() { return mix(new Swatch()); }',
    ['Swatch', 'paint'],
    ['mix', 'Swatch'],
  ],
  ['lua', 'local function helper() end\nlocal function f() helper() end', ['helper'], ['helper']],
  ['luau', 'local function valid() end\nlocal function f() valid() end', ['valid'], ['valid']],
  ['markdown', '# Title\n\ntext', ['Title'], []],
];

// Shiki merges adjacent tokens of the same color (e.g. '# Title'), so match by word.
const hasWord = (content: string, word: string): boolean =>
  content
    .trim()
    .split(/[\s();.,:=]+/)
    .includes(word);

describe.each(DIRECTION_IDS)('scope resolution, direction %s', (dirId) => {
  it('declarations (and Markdown headings) are clay; calls and uses are not', async () => {
    const theme = buildTheme('light', dirId);
    const d = DIRECTIONS[dirId];
    const clay = paletteFor('light', d).tokens[d.roles.declaration.color].hex;
    const reg = { ...(theme as unknown as ThemeRegistrationRaw), name: 'saggar' };
    const hl = await createHighlighter({ themes: [reg], langs: CASES.map((c) => c[0]) });
    for (const [lang, code, declared, used] of CASES) {
      const lines = hl.codeToTokensBase(code, { lang: lang as 'typescript', theme: reg });
      for (const word of declared) {
        const first = lines.flat().find((t) => hasWord(t.content, word));
        expect(first?.color?.toUpperCase(), `${lang}: declaration ${word}`).toBe(clay);
      }
      for (const word of used) {
        const use = lines
          .at(-1)!
          .filter((t) => hasWord(t.content, word))
          .at(-1);
        expect(use, `${lang}: use ${word} found`).toBeDefined();
        expect(use!.color?.toUpperCase(), `${lang}: use ${word}`).not.toBe(clay);
      }
    }
    hl.dispose();
  });
});
