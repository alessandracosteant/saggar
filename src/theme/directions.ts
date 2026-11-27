/**
 * Stylistic directions. Ink (chosen at the Phase 2 checkpoint) is the default theme pair;
 * Terracotta is a warmer second pair on its own palette flavor.
 *
 * Ink:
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
import type { Flavor } from '../palette/flavors.ts';
import type { Variant } from '../palette/hues.ts';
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
  readonly id: 'ink' | 'terracotta';
  readonly name: string;
  readonly pitch: string;
  /** Palette flavor the theme is solved over. */
  readonly flavor: Flavor['id'];
  /** Theme label shown in VS Code, per variant. */
  readonly label: Readonly<Record<Variant, string>>;
  /** File name stem under themes/, e.g. "saggar" → themes/saggar-light.json. */
  readonly file: string;
  /** Clay limited to declarations and headings (Ink); Terracotta makes it the protagonist. */
  readonly preciousClay: boolean;
  readonly roles: Readonly<Record<Role, RoleStyle>>;
}

export const DIRECTIONS: Readonly<Record<Direction['id'], Direction>> = {
  ink: {
    id: 'ink',
    name: 'Ink',
    pitch:
      'Quiet. Four hues; most code is ink. Color marks only keywords, literals and landmarks. ' +
      'Comments in italic (they are not code).',
    flavor: 'saggar',
    label: { light: 'Saggar Light', dark: 'Saggar Dark' },
    file: 'saggar',
    preciousClay: true,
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
  terracotta: {
    id: 'terracotta',
    name: 'Terracotta',
    pitch:
      'Warm. Terracotta is the protagonist: keywords and declarations (bold) in clay, strings ' +
      'and numbers in an ochre brown, everything else in brown ink on parchment or umber. ' +
      'One cool note — slate-grey comments — keeps it distinguishable for every vision.',
    flavor: 'terracotta',
    label: { light: 'Saggar Terracotta Light', dark: 'Saggar Terracotta Dark' },
    file: 'saggar-terracotta',
    preciousClay: false,
    roles: {
      comment: { color: 'syntax.comment', italic: true },
      keyword: { color: 'syntax.clay' },
      storage: { color: 'syntax.clay' },
      operator: { color: 'fg' },
      punctuation: { color: 'fg' },
      string: { color: 'syntax.sage' },
      regexp: { color: 'syntax.sage' },
      escape: { color: 'syntax.clay' },
      number: { color: 'syntax.sage' },
      constant: { color: 'syntax.sage' },
      function: { color: 'fg' },
      // A declaration always follows a clay keyword (function, class, …): weight, not color,
      // tells them apart, and the reader never needs to.
      declaration: { color: 'syntax.clay', bold: true },
      type: { color: 'fg' },
      parameter: { color: 'fg' },
      property: { color: 'fg' },
      key: { color: 'fg' },
      variable: { color: 'fg' },
      namespace: { color: 'fg' },
      tag: { color: 'syntax.clay' },
      attribute: { color: 'syntax.sage' },
      decorator: { color: 'syntax.clay' },
      heading: { color: 'syntax.clay', bold: true },
      link: { color: 'syntax.sage', underline: true },
      code: { color: 'syntax.sage' },
      quote: { color: 'syntax.comment', italic: true },
      emphasis: { color: 'fg', italic: true },
      strong: { color: 'fg', bold: true },
      inserted: { color: 'syntax.sage' },
      deleted: { color: 'syntax.clay', strikethrough: true },
      changed: { color: 'syntax.sage' },
      invalid: { color: 'syntax.clay', underline: true },
    },
  },
};

export const DEFAULT_DIRECTION: Direction['id'] = 'ink';
export const DIRECTION_IDS = Object.keys(DIRECTIONS) as Direction['id'][];
