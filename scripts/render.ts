/**
 * Renders a snippet with a generated theme to SVG (and PNG via resvg), without a browser.
 * Used for README images (Phase 3) and for looking at the directions during design.
 *
 *   node scripts/render.ts                 → previews/png/<direction>-<variant>[-<cvd>].png
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { createHighlighter, type ThemeRegistrationRaw } from 'shiki';
import { compositeStack, simulateHex, type Deficiency } from '../src/engine/index.ts';
import { VARIANTS } from '../src/palette/hues.ts';
import { DIRECTIONS } from '../src/theme/directions.ts';
import { buildTheme, type VscodeTheme } from '../src/theme/vscode.ts';

const ROOT = join(import.meta.dirname, '..');
const OUT = join(ROOT, 'previews', 'png');
const CHAR_W = 7.83; // DejaVu Sans Mono advance at 13px
const LINE_H = 20;
const PAD = 16;

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const toHex = (c: readonly number[]): string =>
  '#' +
  c
    .map((x) =>
      Math.round(x * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
    .toUpperCase();
export const opaque = (base: string, hex: string): string =>
  hex.length === 9
    ? toHex(compositeStack(base, [{ hex: hex.slice(0, 7), alphaByte: parseInt(hex.slice(7), 16) }]))
    : hex;

export function simulateTheme(t: VscodeTheme, d: Deficiency): VscodeTheme {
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

export async function renderSvg(
  theme: VscodeTheme,
  code: string,
  lang: string,
  title: string,
): Promise<string> {
  const reg = { ...(theme as unknown as ThemeRegistrationRaw), name: 'x' };
  const hl = await createHighlighter({ themes: [reg], langs: [lang] });
  const lines = hl.codeToTokensBase(code, { lang: lang as 'typescript', theme: reg });
  hl.dispose();
  const bg = theme.colors['editor.background']!;
  const width = Math.ceil(
    PAD * 2 + 48 + CHAR_W * Math.max(...code.split('\n').map((l) => l.length)),
  );
  const height = PAD * 2 + 22 + LINE_H * lines.length;
  const sel = opaque(bg, theme.colors['editor.selectionBackground']!);
  const src = code.split('\n');
  const selLine = src.findIndex((l) => l.includes('this.cache.set'));
  const curLine = src.findIndex((l) => l.includes('const color'));
  const lineTint = theme.colors['editor.lineHighlightBackground']!;
  const lineBorder = theme.colors['editor.lineHighlightBorder'];
  const y0 = PAD + 22;
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;
  out += `<rect width="100%" height="100%" fill="${bg}"/>`;
  out += `<text x="${PAD}" y="${PAD + 8}" font-family="DejaVu Sans" font-size="11" fill="${theme.colors['descriptionForeground']}">${esc(title)}</text>`;
  if (curLine >= 0) {
    const y = y0 + curLine * LINE_H;
    if (parseInt(lineTint.slice(7, 9) || '00', 16) > 0)
      out += `<rect x="0" y="${y}" width="${width}" height="${LINE_H}" fill="${opaque(bg, lineTint)}"/>`;
    else if (lineBorder)
      out += `<rect x="0.5" y="${y + 0.5}" width="${width - 1}" height="${LINE_H - 1}" fill="none" stroke="${lineBorder}"/>`;
  }
  if (selLine >= 0) {
    const indent = src[selLine]!.length - src[selLine]!.trimStart().length;
    const x = PAD + 48 + CHAR_W * indent;
    out += `<rect x="${x}" y="${y0 + selLine * LINE_H}" width="${CHAR_W * (src[selLine]!.length - indent)}" height="${LINE_H}" fill="${sel}"/>`;
  }
  lines.forEach((tokens, i) => {
    const y = y0 + i * LINE_H + 14;
    out += `<text x="${PAD + 36}" y="${y}" text-anchor="end" font-family="DejaVu Sans Mono" font-size="13" fill="${theme.colors['editorLineNumber.foreground']}">${i + 1}</text>`;
    let col = 0;
    for (const t of tokens) {
      const style = (t.fontStyle ?? 0) & 1 ? ' font-style="italic"' : '';
      const weight = (t.fontStyle ?? 0) & 2 ? ' font-weight="bold"' : '';
      const deco = (t.fontStyle ?? 0) & 4 ? ' text-decoration="underline"' : '';
      if (t.content.trim()) {
        out += `<text x="${(PAD + 48 + CHAR_W * col).toFixed(1)}" y="${y}" font-family="DejaVu Sans Mono" font-size="13" fill="${t.color}"${style}${weight}${deco} xml:space="preserve">${esc(t.content)}</text>`;
      }
      col += t.content.length;
    }
  });
  return out + '</svg>';
}

export function toPng(svg: string): Buffer {
  return new Resvg(svg, { font: { loadSystemFonts: true, defaultFontFamily: 'DejaVu Sans Mono' } })
    .render()
    .asPng();
}

if (import.meta.main) {
  mkdirSync(OUT, { recursive: true });
  const code = readFileSync(join(ROOT, 'previews', 'snippets', 'sample.ts'), 'utf8').trimEnd();
  for (const dir of Object.values(DIRECTIONS))
    for (const variant of VARIANTS) {
      const theme = buildTheme(variant, dir.id);
      for (const sim of [
        undefined,
        'protanopia',
        'deuteranopia',
        'tritanopia',
        'tritanopiaBrettel',
      ] as const) {
        const t = sim ? simulateTheme(theme, sim) : theme;
        const name = `${dir.id}-${variant}${sim ? '-' + sim : ''}`;
        writeFileSync(
          join(OUT, `${name}.png`),
          toPng(
            await renderSvg(
              t,
              code,
              'typescript',
              `${dir.name} · ${variant}${sim ? ' · ' + sim : ''}`,
            ),
          ),
        );
      }
    }
  console.log(`wrote ${OUT}`);
}
