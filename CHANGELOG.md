# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.1] — 2026-11-27

### Changed

- New icon: a hand-drawn sketch of a lidded saggar on a kiln shelf, ivory on clay.

## [0.1.0] — 2026-11-27

### Added

- Saggar Light and Saggar Dark, generated from OKLCH token specifications.
- Saggar Terracotta Light and Saggar Terracotta Dark: a warmer pair on its own palette flavor
  (terracotta keywords and declarations, ochre-brown literals, parchment/umber surfaces,
  terracotta status bar, slate-grey comments).
- Contrast solved by construction: main text ≥ 7:1, syntax and secondary text ≥ 4.5:1,
  indicators ≥ 3:1 (WCAG 2.x), on every surface text sits on, including translucent highlights.
- Syntax colors distinguishable (ΔE_OK) under simulated protanopia, deuteranopia and tritanopia
  (Machado 2009; Brettel 1997 for tritanopia).
- Coverage of all color keys of VS Code 1.147 with no literal default left unset.
- Semantic token colors consistent with TextMate scopes.
- Independent contrast audit (`docs/contrast-report.md`).
