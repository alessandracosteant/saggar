/**
 * Stylistic directions. Both share the engine, the surfaces and the workbench; they differ in
 * which palette the syntax group is solved over and in how roles are colored.
 *
 * Clay (in both): declarations (where a function/class/type is DEFINED) and Markdown headings —
 * landmarks for scanning a file, rare enough to stay precious. Plus cursor, focus, active tab
 * and the primary button in the workbench.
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
  readonly id: 'ink' | 'glaze';
  readonly name: string;
  readonly pitch: string;
  /** Syntax tokens left out of the optimization (and never used by roles). */
  readonly exclude: readonly TokenName[];
  /** Clay anchor tolerance (ΔE_OK) for this direction. */
  readonly anchorDeltaE: number;
  readonly roles: Readonly<Record<Role, RoleStyle>>;
}

const shared = {
  comment: { color: 'syntax.comment' },
  keyword: { color: 'syntax.plum' },
  storage: { color: 'syntax.plum' },
  operator: { color: 'fg' },
  punctuation: { color: 'fg' },
  string: { color: 'syntax.sage' },
  regexp: { color: 'syntax.sage' },
  escape: { color: 'syntax.blue' },
  function: { color: 'fg' },
  declaration: { color: 'syntax.clay' },
  parameter: { color: 'fg' },
  property: { color: 'fg' },
  variable: { color: 'fg' },
  namespace: { color: 'fg' },
  tag: { color: 'syntax.plum' },
  attribute: { color: 'syntax.blue' },
  decorator: { color: 'syntax.plum' },
  heading: { color: 'syntax.clay', bold: true },
  link: { color: 'syntax.blue', underline: true },
  code: { color: 'syntax.sage' },
  quote: { color: 'syntax.comment' },
  emphasis: { color: 'fg', italic: true },
  strong: { color: 'fg', bold: true },
  inserted: { color: 'syntax.blue' },
  deleted: { color: 'syntax.clay', strikethrough: true },
  changed: { color: 'syntax.plum' },
  invalid: { color: 'syntax.clay', underline: true },
} as const satisfies Partial<Record<Role, RoleStyle>>;

export const DIRECTIONS: Readonly<Record<Direction['id'], Direction>> = {
  ink: {
    id: 'ink',
    name: 'Ink',
    pitch:
      'Quiet. Four hues; most code is ink. Color marks only keywords, literals and landmarks. ' +
      'Comments in italic (they are not code).',
    exclude: ['syntax.teal'],
    anchorDeltaE: 0.04,
    roles: {
      ...shared,
      comment: { color: 'syntax.comment', italic: true },
      quote: { color: 'syntax.comment', italic: true },
      number: { color: 'syntax.blue' },
      constant: { color: 'syntax.blue' },
      type: { color: 'fg' },
      key: { color: 'syntax.blue' },
    },
  },
  glaze: {
    id: 'glaze',
    name: 'Glaze',
    pitch:
      'Richer. Five hues; types get their own color (teal), constants are blue, keys plum. ' +
      'Comments upright.',
    exclude: [],
    anchorDeltaE: 0.02,
    roles: {
      ...shared,
      number: { color: 'syntax.blue' },
      constant: { color: 'syntax.blue' },
      type: { color: 'syntax.teal' },
      key: { color: 'syntax.teal' },
    },
  },
};

/** The direction the committed theme files are built from (until the checkpoint decides). */
export const DEFAULT_DIRECTION: Direction['id'] = 'glaze';
