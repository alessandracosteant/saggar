/**
 * README images, rendered from the generated themes with the same code as the previews:
 *   docs/images/preview.png — the same snippet in Saggar Light and Saggar Dark, side by side
 *   docs/images/terracotta.png — the same snippet in Saggar Terracotta Light and Dark
 *   docs/images/cvd.png     — Saggar Light as seen with normal vision, deuteranopia,
 *                             protanopia and tritanopia (Brettel 1997), side by side
 *
 *   npm run images
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_DIRECTION } from '../src/theme/directions.ts';
import { buildTheme } from '../src/theme/vscode.ts';
import { renderSvg, simulateTheme, toPng } from './render.ts';

const ROOT = join(import.meta.dirname, '..');
const OUT = join(ROOT, 'docs', 'images');
const GAP = 16;

/** Lays out complete <svg> documents in a row (nested <svg> elements). */
function row(svgs: string[], background: string): string {
  const sizes = svgs.map((s) => {
    const m = /width="(\d+(?:\.\d+)?)" height="(\d+(?:\.\d+)?)"/.exec(s)!;
    return { w: Number(m[1]), h: Number(m[2]) };
  });
  const width = sizes.reduce((a, s) => a + s.w, 0) + GAP * (svgs.length + 1);
  const height = Math.max(...sizes.map((s) => s.h)) + GAP * 2;
  let x = GAP;
  const parts = svgs.map((s, i) => {
    const inner = s.replace('<svg ', `<svg x="${x}" y="${GAP}" `);
    x += sizes[i]!.w + GAP;
    return inner;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${background}"/>${parts.join('')}</svg>`;
}

/** Stacks complete <svg> documents vertically (no extra gap: rows carry their own). */
function column(svgs: string[], background: string): string {
  const sizes = svgs.map((s) => {
    const m = /width="(\d+(?:\.\d+)?)" height="(\d+(?:\.\d+)?)"/.exec(s)!;
    return { w: Number(m[1]), h: Number(m[2]) };
  });
  const width = Math.max(...sizes.map((s) => s.w));
  const height = sizes.reduce((a, s) => a + s.h, 0);
  let y = 0;
  const parts = svgs.map((s, i) => {
    const inner = s.replace('<svg ', `<svg x="0" y="${y}" `);
    y += sizes[i]!.h;
    return inner;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${background}"/>${parts.join('')}</svg>`;
}

const code = readFileSync(join(ROOT, 'previews', 'snippets', 'readme.ts'), 'utf8').trimEnd();
const light = buildTheme('light', DEFAULT_DIRECTION);
const dark = buildTheme('dark', DEFAULT_DIRECTION);
mkdirSync(OUT, { recursive: true });

writeFileSync(
  join(OUT, 'preview.png'),
  toPng(
    row(
      [
        await renderSvg(light, code, 'typescript', 'Saggar Light'),
        await renderSvg(dark, code, 'typescript', 'Saggar Dark'),
      ],
      '#ECEAE4',
    ),
  ),
);

writeFileSync(
  join(OUT, 'terracotta.png'),
  toPng(
    row(
      [
        await renderSvg(
          buildTheme('light', 'terracotta'),
          code,
          'typescript',
          'Saggar Terracotta Light',
        ),
        await renderSvg(
          buildTheme('dark', 'terracotta'),
          code,
          'typescript',
          'Saggar Terracotta Dark',
        ),
      ],
      '#ECEAE4',
    ),
  ),
);

const sims = [
  ['normal vision', light],
  ['deuteranopia', simulateTheme(light, 'deuteranopia')],
  ['protanopia', simulateTheme(light, 'protanopia')],
  ['tritanopia (Brettel 1997)', simulateTheme(light, 'tritanopiaBrettel')],
] as const;
const cvdPanels: string[] = [];
for (const [label, theme] of sims)
  cvdPanels.push(await renderSvg(theme, code, 'typescript', label));
// 2 × 2 grid: two rows, stacked (a row is itself an <svg>, so it nests).
const top = row(cvdPanels.slice(0, 2), '#ECEAE4');
const bottom = row(cvdPanels.slice(2), '#ECEAE4');
writeFileSync(join(OUT, 'cvd.png'), toPng(column([top, bottom], '#ECEAE4')));
console.log(`wrote ${OUT}/preview.png, terracotta.png and cvd.png`);
