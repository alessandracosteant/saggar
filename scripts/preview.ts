/**
 * Renders the stylistic directions with Shiki (TextMate highlighting, as in VS Code without a
 * language server) into previews/directions.html: every snippet in light and dark, the selection
 * and find tints, and the same code as seen with protanopia, deuteranopia and tritanopia
 * (simulated with the same engine the audit uses).
 *
 *   npm run preview
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { createHighlighter, type ThemeRegistrationRaw } from 'shiki';
import {
  compositeStack,
  deltaEOKHex,
  hexToOklch,
  simulateHex,
  type Deficiency,
} from '../src/engine/index.ts';
import { VARIANTS, type Variant } from '../src/palette/hues.ts';
import { SYNTAX_TOKENS } from '../src/palette/tokens.ts';
import { DIRECTIONS, type Direction } from '../src/theme/directions.ts';
import { buildTheme, paletteFor, type VscodeTheme } from '../src/theme/vscode.ts';

const ROOT = join(import.meta.dirname, '..');
const SNIPPETS = join(ROOT, 'previews', 'snippets');
const LANG: Record<string, string> = {
  '.ts': 'typescript',
  '.tsx': 'tsx',
  '.py': 'python',
  '.rs': 'rust',
  '.go': 'go',
  '.json': 'json',
  '.yaml': 'yaml',
  '.md': 'markdown',
  '.html': 'html',
  '.css': 'css',
  '.sh': 'bash',
  '.lua': 'lua',
  '.luau': 'luau',
};
const files = readdirSync(SNIPPETS)
  .filter((f) => extname(f) in LANG)
  .sort((a, b) => (a === 'sample.ts' ? -1 : b === 'sample.ts' ? 1 : a < b ? -1 : 1));

const opaque = (base: string, hex: string): string =>
  hex.length === 9
    ? compositeStack(base, [{ hex: hex.slice(0, 7), alphaByte: parseInt(hex.slice(7), 16) }])
        .map((c) =>
          Math.round(c * 255)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
        .replace(/^/, '#')
        .toUpperCase()
    : hex;

/** A copy of the theme with every color passed through a CVD simulation (tints composited first). */
function simulateTheme(t: VscodeTheme, d: Deficiency): VscodeTheme {
  const bg = t.colors['editor.background']!;
  const sim = (hex: string): string => simulateHex(opaque(bg, hex), d);
  return {
    ...t,
    name: `${t.name}-${d}`,
    colors: Object.fromEntries(Object.entries(t.colors).map(([k, v]) => [k, sim(v)])),
    tokenColors: t.tokenColors.map((r) => ({
      ...r,
      settings: {
        ...r.settings,
        ...(r.settings.foreground ? { foreground: sim(r.settings.foreground) } : {}),
      },
    })),
  };
}

interface Rendered {
  key: string;
  theme: VscodeTheme;
  variant: Variant;
  dir: Direction;
  sim?: Deficiency;
}
const rendered: Rendered[] = [];
for (const dir of Object.values(DIRECTIONS))
  for (const variant of VARIANTS) {
    const theme = buildTheme(variant, dir.id);
    rendered.push({ key: `${dir.id}-${variant}`, theme, variant, dir });
    for (const d of ['protanopia', 'deuteranopia', 'tritanopia'] as const)
      rendered.push({
        key: `${dir.id}-${variant}-${d}`,
        theme: simulateTheme(theme, d),
        variant,
        dir,
        sim: d,
      });
  }

const highlighter = await createHighlighter({
  themes: rendered.map((r) => ({ ...(r.theme as unknown as ThemeRegistrationRaw), name: r.key })),
  langs: Object.values(LANG),
});

function block(r: Rendered, file: string, decorate: boolean): string {
  const code = readFileSync(join(SNIPPETS, file), 'utf8').trimEnd();
  const c = r.theme.colors;
  const bg = c['editor.background']!;
  const lineTint = c['editor.lineHighlightBackground']!;
  const lineBorder = c['editor.lineHighlightBorder'];
  const sel = opaque(bg, c['editor.selectionBackground']!);
  const find = opaque(bg, c['editor.findMatchBackground']!);
  const findBorder = c['editor.findMatchBorder'];
  const lines = code.split('\n');
  const findLine = lines.findIndex((l) => l.includes('solveLightness({'));
  const findCol = findLine >= 0 ? lines[findLine]!.indexOf('solveLightness') : -1;
  const selLine = lines.findIndex((l) => l.includes('this.cache.set'));
  const curLine = lines.findIndex((l) => l.includes('const color'));
  const html = highlighter.codeToHtml(code, {
    lang: LANG[extname(file)]!,
    theme: r.key,
    decorations:
      decorate && findCol >= 0 && selLine >= 0
        ? [
            {
              start: { line: findLine, character: findCol },
              end: { line: findLine, character: findCol + 14 },
              properties: { style: `background:${find};outline:1px solid ${findBorder};` },
            },
            {
              start: { line: selLine, character: 4 },
              end: { line: selLine, character: lines[selLine]!.length },
              properties: { style: `background:${sel}` },
            },
          ]
        : [],
    transformers: [
      {
        line(node, line) {
          if (decorate && line - 1 === curLine) {
            const alpha = parseInt(lineTint.slice(7, 9) || '00', 16);
            node.properties.style =
              alpha > 0
                ? `background:${opaque(bg, lineTint)};display:inline-block;width:100%`
                : `box-shadow:inset 0 1px 0 ${lineBorder},inset 0 -1px 0 ${lineBorder};display:inline-block;width:100%`;
          }
        },
      },
    ],
  });
  return html;
}

const swatches = (variant: Variant, dir: Direction): string => {
  const p = paletteFor(variant, dir);
  const rows = SYNTAX_TOKENS.filter((n) => !dir.exclude.includes(n)).map((n) => {
    const t = p.tokens[n];
    const o = hexToOklch(t.hex);
    const worst = Math.min(...t.checks.map((c) => c.contrast));
    return `<tr><td><span class="sw" style="background:${t.hex}"></span>${n.replace('syntax.', '')}</td><td><code>${t.hex}</code></td><td>${o.L.toFixed(3)}</td><td>${o.C.toFixed(3)}</td><td>${worst.toFixed(2)}</td></tr>`;
  });
  const s = p.syntax;
  const verdict = s.minRatio >= 1 ? `<b class="ok">passes</b>` : `<b class="ko">fails</b>`;
  const sel = p.tokens.selection;
  return `<div class="pal"><table><tr><th>${variant}</th><th>hex</th><th>L</th><th>C</th><th>worst CR</th></tr>${rows.join('')}</table>
  <p>ΔE margin ${s.minRatio.toFixed(3)}× threshold — ${verdict}<br>active: <code>${s.active.a.replace('syntax.', '')}–${s.active.b.replace('syntax.', '')}</code> (${s.active.vision})<br>
  selection <code>${sel.hex}</code> → <span class="sw" style="background:${sel.composite}"></span><code>${sel.composite}</code> (ΔE ${sel.visibility?.toFixed(3)})<br>
  clay vs reference #D97757: ΔE ${deltaEOKHex(p.tokens['syntax.clay'].hex, '#D97757').toFixed(3)}</p></div>`;
};

const pane = (r: Rendered, file: string, decorate: boolean): string =>
  `<div class="pane" style="background:${r.theme.colors['editor.background']};border-color:${r.theme.colors['editorGroup.border']}"><div class="cap" style="color:${r.theme.colors['descriptionForeground']}">${r.variant}${r.sim ? ' · ' + r.sim : ''}</div>${block(r, file, decorate)}</div>`;

const get = (key: string): Rendered => rendered.find((r) => r.key === key)!;
let body = '';
for (const dir of Object.values(DIRECTIONS)) {
  body += `<section><h2>${dir.name}</h2><p class="pitch">${dir.pitch}</p><div class="pals">${VARIANTS.map((v) => swatches(v, dir)).join('')}</div>`;
  body += `<h3>TypeScript — current line, selection, find match</h3><div class="row">${VARIANTS.map((v) => pane(get(`${dir.id}-${v}`), 'sample.ts', true)).join('')}</div>`;
  body += `<h3>Simulated color vision (Machado et al. 2009)</h3>`;
  for (const v of VARIANTS)
    body += `<div class="row three">${(['protanopia', 'deuteranopia', 'tritanopia'] as const).map((d) => pane(get(`${dir.id}-${v}-${d}`), 'sample.ts', true)).join('')}</div>`;
  body += `<details><summary>All languages (${files.length})</summary>`;
  for (const f of files)
    body += `<h4>${LANG[extname(f)]}</h4><div class="row">${VARIANTS.map((v) => pane(get(`${dir.id}-${v}`), f, false)).join('')}</div>`;
  body += `</details></section>`;
}

const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Saggar — directions</title>
<style>
body{margin:0;padding:24px;font:14px/1.5 system-ui,sans-serif;background:#ECEAE4;color:#14120C}
h1{margin:0 0 4px}h2{margin:32px 0 4px;font-size:22px}h3{margin:20px 0 8px;font-size:15px}h4{margin:14px 0 6px;font-size:13px;font-family:ui-monospace,monospace}
.pitch{margin:0 0 12px;max-width:70ch}.note{max-width:80ch}
.row{display:grid;grid-template-columns:1fr 1fr;gap:12px}.row.three{grid-template-columns:repeat(3,1fr);margin-bottom:12px}
.pane{border:1px solid;border-radius:6px;overflow:auto}.pane pre{margin:0;padding:10px 14px;font:13px/1.55 'JetBrains Mono','IBM Plex Mono',ui-monospace,monospace;background:transparent!important}
.cap{font:11px ui-monospace,monospace;padding:6px 14px 0}
.pals{display:flex;gap:24px;flex-wrap:wrap}.pal table{border-collapse:collapse;font-size:12px}.pal td,.pal th{padding:2px 8px;text-align:left}
.sw{display:inline-block;width:12px;height:12px;border-radius:2px;margin-right:6px;vertical-align:-1px;border:1px solid #0002}
.ok{color:#2b6a2b}.ko{color:#a9363b}code{font-family:ui-monospace,monospace}
@media (max-width:900px){.row,.row.three{grid-template-columns:1fr}}
</style></head><body>
<h1>Saggar — two directions</h1>
<p class="note">Generated by <code>npm run preview</code> from the same token specs as the theme. TextMate highlighting only (Shiki), as VS Code renders before a language server loads. Line highlight: tint in dark, border in light.</p>
${body}</body></html>`;
writeFileSync(join(ROOT, 'previews', 'directions.html'), page);
console.log('wrote previews/directions.html');
