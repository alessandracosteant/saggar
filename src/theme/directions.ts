/**
 * Stylistic direction: Ink (chosen at the Phase 2 checkpoint).
 *
 * Quiet. Four hues (clay, sage, plum, blue) plus the neutral comment; most code is ink. Color
 * marks keywords, literals and landmarks; comments are italic (they are not code).
 *
 * Clay: declarations (where a function/class/type is DEFINED) and Markdown headings —
 * landmarks for scanning a file, rare enough to stay precious. Plus cursor, focus, active tab,
 * current find match and the primary button in the workbench.
 *
 * The five-hue alternative ("Glaze", teal for types) is in git history and in the frontier of
 * docs/math.md §11: in light it cannot meet the distinguishability thresholds.
 */
import type { TokenName } from '../palette/tokens.ts';
import type { Role } from './roles.ts';

export interface RoleStyle {
  readonly color: TokenName;
  readonly italic?: boolean;
  readonly bold?: boolean;
  readonly underline?: boolean;
  readonly strikethrough?: boolean;
}

export interface Direction {
  readonly id: 'ink';
  readonly name: string;
  readonly pitch: string;
  readonly roles: Readonly<Record<Role, RoleStyle>>;
}

export const DIRECTIONS: Readonly<Record<Direction['id'], Direction>> = {
  ink: {
    id: 'ink',
    name: 'Ink',
    pitch:
      'Quiet. Four hues; most code is ink. Color marks only keywords, literals and landmarks. ' +
      'Comments in italic (they are not code).',
    roles: {
      comment: { color: 'syntax.comment', italic: true },
      keyword: { color: 'syntax.plum' },
      storage: { color: 'syntax.plum' },
      operator: { color: 'fg' },
      punctuation: { color: 'fg' },
      string: { color: 'syntax.sage' },
      regexp: { color: 'syntax.sage' },
      escape: { color: 'syntax.blue' },
      number: { color: 'syntax.blue' },
      constant: { color: 'syntax.blue' },
      function: { color: 'fg' },
      declaration: { color: 'syntax.clay' },
      type: { color: 'fg' },
      parameter: { color: 'fg' },
      property: { color: 'fg' },
      key: { color: 'syntax.blue' },
      variable: { color: 'fg' },
      namespace: { color: 'fg' },
      tag: { color: 'syntax.plum' },
      attribute: { color: 'syntax.blue' },
      decorator: { color: 'syntax.plum' },
      heading: { color: 'syntax.clay', bold: true },
      link: { color: 'syntax.blue', underline: true },
      code: { color: 'syntax.sage' },
      quote: { color: 'syntax.comment', italic: true },
      emphasis: { color: 'fg', italic: true },
      strong: { color: 'fg', bold: true },
      inserted: { color: 'syntax.blue' },
      deleted: { color: 'syntax.clay', strikethrough: true },
      changed: { color: 'syntax.plum' },
      invalid: { color: 'syntax.clay', underline: true },
    },
  },
};

export const DEFAULT_DIRECTION: Direction['id'] = 'ink';
