# Manual QA

Automated checks cover contrast, distinguishability, key coverage and scope resolution. These
steps cover what only a real editor can show. Run them in **VS Code** and in **VSCodium**, for
**Saggar Light** and **Saggar Dark**.

## Setup

- [ ] Open this repository, press <kbd>F5</kbd> (Extension Development Host), or install
      `saggar.vsix` (Extensions → `…` → _Install from VSIX…_).
- [ ] `Preferences: Color Theme` lists _Saggar Light_ and _Saggar Dark_; both apply without errors
      (`Help → Toggle Developer Tools → Console`: no theme warnings).
- [ ] With `window.autoDetectColorScheme: true` and the two `preferred…ColorTheme` settings from
      the README, switching the OS appearance switches the theme.

## Editor

Open `previews/snippets/` (13 languages) and a real project.

- [ ] Text is comfortable; comments are visibly the quietest color; declarations (function, class,
      interface names where defined) and Markdown headings are terracotta; nothing else is.
- [ ] Select a block: the selection is clearly visible (light: warm highlighter; dark: sober blue)
      and every color on it stays readable. Same with the cursor on the selected line.
- [ ] Find (<kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>F</kbd>): the current match has a terracotta border;
      other matches a light tint.
- [ ] Current line: a thin border in light, a faint tint in dark.
- [ ] Bracket pairs, indent guides, whitespace (`editor.renderWhitespace: all`), rulers, folding,
      sticky scroll, inlay hints, CodeLens, ghost text (inline suggestions) are legible and quiet.
- [ ] Squiggles: error, warning, info are distinguishable by color **and** style.
- [ ] With a language server running (e.g. TypeScript): wait for semantic highlighting — **no token
      changes color** when it kicks in (`Developer: Inspect Editor Tokens and Scopes` shows both).

## Workbench

- [ ] Activity bar, side bar, title bar, status bar, panel and tabs read as flat surfaces separated
      by thin borders; the active tab has a terracotta top border.
- [ ] Explorer git decorations: modified, added/untracked, deleted, ignored (dimmer but readable),
      conflicts. Problems panel, search results, breadcrumbs, quick open (<kbd>Ctrl</kbd>+<kbd>P</kbd>),
      command palette, notifications, hovers, suggest widget, peek view (<kbd>Alt</kbd>+<kbd>F12</kbd>).
- [ ] Buttons (primary terracotta with dark text; secondary), inputs and dropdowns (visible
      borders), checkboxes, badges.
- [ ] Settings editor, keybindings editor, extensions view, welcome page.
- [ ] Debug: start a session — status bar turns terracotta; breakpoints (normal, disabled,
      unverified), current stack frame, debug toolbar, variables view.
- [ ] Testing view icons; terminal with `ls --color`, `git log --graph --color`, a 16-color test
      (`for i in {0..15}; do printf "\e[38;5;${i}m%3d " $i; done; echo`); bright black is readable.
- [ ] Diff editor and 3-way merge editor: added (blue) and removed (salmon) are distinguishable;
      code on them is readable.
- [ ] Chat / agent panels, if enabled: no stray default blue.

## Pixel checks (open TODOs in docs/math.md)

- [ ] **Compositing.** Take a screenshot of a selected word in Saggar Light; sample the selection
      background with a color picker. Expected `#FBE7A1` (± 1 per channel) — this confirms that
      VS Code blends translucent colors in gamma-encoded sRGB, as the generator assumes.
- [ ] **Generated theme cross-check.** Run `Developer: Generate Color Theme From Current Settings`;
      any color key listed there that is not in `data/vscode-colors.json` should be reported (it
      would mean a key the extraction missed).

## VSCodium specifics

- [ ] Installed from Open VSX (once published) and from the `.vsix`.
- [ ] Same checks as above; VSCodium tracks VS Code releases, so keys should match.
