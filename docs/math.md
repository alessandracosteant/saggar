# The math behind Saggar

Every formula the generator uses, where it comes from, and which test checks it.
Numbers in the examples are produced by the code (`src/engine/`), not typed by hand.

Sources are listed at the end. Where we are not sure of a claim, it says **TODO**.

---

## 1. sRGB transfer function

A hex code stores _gamma-encoded_ values. Light adds linearly only after decoding them
(IEC 61966-2-1):

$$
c_\text{lin} = \begin{cases} c / 12.92 & c \le 0.04045 \\ \left(\frac{c + 0.055}{1.055}\right)^{2.4} & c > 0.04045 \end{cases}
\qquad
c = \begin{cases} 12.92\, c_\text{lin} & c_\text{lin} \le 0.0031308 \\ 1.055\, c_\text{lin}^{1/2.4} - 0.055 & \text{otherwise} \end{cases}
$$

Example: clay `#D97757` = (0.8510, 0.4667, 0.3412) encoded → (0.6939, 0.1845, 0.0953) linear.

WCAG 2.0/2.1 print the threshold as 0.03928, while the sRGB standard uses 0.04045. No 8-bit value
falls between the two (10/255 = 0.03922, 11/255 = 0.04314), so on hex colors both give identical
results. `test/engine/contrast.test.ts` checks this for all 256 values.

Code: `src/engine/srgb.ts`. Tests: `test/engine/srgb.test.ts`.

## 2. Relative luminance and contrast ratio (WCAG 2.x)

$$
Y = 0.2126\,R_\text{lin} + 0.7152\,G_\text{lin} + 0.0722\,B_\text{lin}
\qquad
\text{CR} = \frac{Y_\text{lighter} + 0.05}{Y_\text{darker} + 0.05} \in [1, 21]
$$

Example: Y(clay) = 0.2863, Y(ivory `#FAF9F5`) = 0.9467, Y(slate `#141413`) = 0.0070, so
CR(clay, ivory) = 2.963 (fails 4.5) and CR(clay, slate) = 5.905.

Thresholds used by the project:

| Use                                        | Minimum | WCAG criterion                 |
| ------------------------------------------ | ------- | ------------------------------ |
| Main text                                  | 7 : 1   | 1.4.6 Contrast (Enhanced), AAA |
| Syntax (comments included), secondary text | 4.5 : 1 | 1.4.3 Contrast (Minimum), AA   |
| Non-text indicators (focus, cursor, icons) | 3 : 1   | 1.4.11 Non-text Contrast       |

Inactive or disabled elements are exempt, as WCAG allows.

**Directional contrast.** The symmetric ratio is not monotone in the text luminance: it falls,
reaches 1 and then rises again on the other side of the background. The solver uses
$\text{CR}_\downarrow = (Y_\text{bg} + 0.05)/(Y_\text{text} + 0.05)$ for dark-on-light text (and
the reciprocal for light-on-dark), which _is_ monotone and drops below 1 on the wrong side.

Code: `src/engine/contrast.ts`.

## 3. OKLab and OKLCH (Ottosson 2020)

Linear sRGB → an LMS-like cone space (matrix $M_1$) → cube root (a model of the eye's
non-linear compression) → opponent axes (matrix $M_2$):

$$
\begin{pmatrix} l \\ m \\ s \end{pmatrix} = M_1 \begin{pmatrix} R \\ G \\ B \end{pmatrix}_\text{lin},
\qquad
\begin{pmatrix} L \\ a \\ b \end{pmatrix} = M_2 \begin{pmatrix} \sqrt[3]{l} \\ \sqrt[3]{m} \\ \sqrt[3]{s} \end{pmatrix}
$$

with the matrices published in Ottosson's post (see `src/engine/oklab.ts`). OKLCH is the polar
form: $C = \sqrt{a^2 + b^2}$, $h = \operatorname{atan2}(b, a)$.

Example: clay → OKLab (0.6724, 0.1020, 0.0819) → OKLCH (0.672, 0.131, 38.8°).

The 10-digit published matrices are not exact inverses: the round trip
sRGB → OKLab → sRGB has an error of about 2·10⁻⁶, about 2000× below one 8-bit step.
CSS Color 4 publishes higher-precision matrices; switching to them is a possible refinement.

Tests: `test/engine/oklab.test.ts`, which compares against culori (an independent
implementation, used only as a test oracle) and checks the round trip on a 32³ grid.

## 4. Gamut mapping by chroma reduction

Not every (L, C, h) exists on an sRGB screen. Example: ochre at (0.561, 0.12, 75°) has linear
RGB (0.338, 0.140, **−0.0017**), so blue is negative and the color is out of gamut. We keep L and h
fixed and lower C by bisection until the color fits: the largest in-gamut chroma there is 0.1183.

This is the core of the CSS Color 4 gamut-mapping algorithm, without its final "clip if within
one JND" shortcut. We always reduce chroma exactly, which keeps L exact. That matters because L
is what the contrast solver controls.

Bisection on C requires the in-gamut chroma values along a ray (fixed L, h) to form a single
interval [0, Cmax]. This is not a theorem we rely on blindly: `test/engine/gamut.test.ts` checks
it on a grid (L step 0.02, h step 5°, 41 chroma samples per ray).

Code: `src/engine/gamut.ts`.

## 5. Solving lightness for a contrast target (bisection)

Given hue h, chroma C, a background and a target ratio T, find L* such that the
gamut-mapped color reaches CR = T, as close to the background as possible.

**Why bisection converges.** Let $f(L) = \text{CR}_\downarrow(Y(\text{gamutMap}(L, C, h)))$.
If $f$ is continuous and monotone on $[a, b]$ with $f(a) \ge T > f(b)$, the intermediate value
theorem gives a crossing, and monotonicity makes it unique. Halving the interval keeps the
invariant $f(\text{pass}) \ge T > f(\text{fail})$, so after $n$ steps the error is at most
$(b - a)/2^n$. With 60 iterations that is ≈ 8.5·10⁻¹⁹, far below float precision.

First steps for clay on ivory, T = 4.5:
`L=0.510 → 5.79 ✓ | 0.755 → 2.18 ✗ | 0.633 → 3.47 ✗ | 0.571 → 4.46 ✗ | 0.541 → 5.08 ✓ | …` →
L* = 0.56914.

**Why f is monotone (and why we test it rather than assume it).** At fixed (a, b), each of
$l' = \sqrt[3]{l}, m', s'$ is $L$ plus a constant, so each cone response $l = l'^3$ is strictly
increasing in L. But luminance is a _signed_ mix of them. Composing the WCAG weights with the
OKLab inverse matrix gives

$$
Y = -0.0408\, l + 1.1125\, m - 0.0717\, s
\quad\Rightarrow\quad
\frac{\partial Y}{\partial L} = 3\,(-0.0408\, l'^2 + 1.1125\, m'^2 - 0.0717\, s'^2)
$$

This is positive near the neutral axis, where l' ≈ m' ≈ s', but not provably positive for every
chroma. On top of that, gamut mapping changes C as L moves. So `test/engine/monotonic.test.ts`
checks $Y$ is non-decreasing on the whole search domain for every hue in 1° steps at five chroma
values, and for every palette hue at its exact chroma with L step 0.0005.

**Search domain [0.02, 1].** Below L ≈ 0.02 the linear channels are ~10⁻⁸, smaller than the
gamut tolerance (10⁻⁷), so "in gamut" stops meaning anything and luminance wobbles at the 10⁻⁹
level. The test found exactly this. Excluding that range costs nothing, because every color
with L < 0.02 quantizes to `#000000`.

Code: `src/engine/solve.ts` (`solveLightness`).

## 6. The quantization rule

The exact solution is not a hex. Rounding to the nearest 8-bit value can break a constraint
that the ideal color met exactly: clay on ivory at 4.5 rounds to `#B65838`, which measures
**4.4875**. The rule:

1. take the 8 combinations of ⌊·⌋/⌈·⌉ on the three channels of the ideal color;
2. keep those that satisfy the constraint (on the final hex, against final hexes);
3. pick the one with the smallest ΔE_OK from the ideal;
4. if none passes, move L by one step (0.001) **away from the background** and repeat. The
   distance is still measured from the original ideal.

Example: 6 of the 8 candidates fail (including `#B65838`). The rule returns `#B65738`, with
contrast 4.5207 and ΔE_OK 0.0013 from the ideal (one JND is 0.02), and no L step needed.

Code: `src/engine/solve.ts` (`quantize`). Test: `test/engine/solve.test.ts`.

## 7. ΔE_OK and distinguishability

$$\Delta E_\text{OK} = \sqrt{\Delta L^2 + \Delta a^2 + \Delta b^2}$$

CSS Color 4 uses ΔE_OK = 0.02 as a just-noticeable difference (JND) in its gamut-mapping
algorithm. Syntax colors are thin glyph strokes, where discrimination is much worse than for
large patches. **TODO:** cite a measurement of the small-target effect (we believe Carter &
Silverstein 2010, "Size matters", _J. SID_, is relevant; not yet verified).

Thresholds (`src/palette/distinguish.ts`), a **declared design decision** (confirmed at the
Phase 1 checkpoint), not a standard:

| Vision                                           | Minimum ΔE_OK between any two syntax colors |
| ------------------------------------------------ | ------------------------------------------- |
| normal                                           | 0.10 (5 × JND)                              |
| protanopia, deuteranopia, tritanopia (simulated) | 0.05 (2.5 × JND)                            |

Where they come from, and why they matter beyond color-blind users:

- The JND of 0.02 is measured on **color patches**. Code is **thin text**: a glyph stroke covers
  a tiny visual angle, and discrimination drops sharply on small targets.
- On small fields, even observers with normal color vision behave almost like **tritanopes**
  ("small-field tritanopia"): the blue–yellow channel is the first to fail, because S cones are
  sparse and absent from the very centre of the fovea. So the tritan simulation is not a niche
  check — it approximates what **everyone** sees on small text. (Classic reference: E. N. Willmer
  and W. D. Wright, "Colour sensitivity of the fovea centralis", _Nature_ 156, 1945 —
  **TODO:** verify the citation details.)
- ΔE is always computed on the **quantized hexes** actually written to the theme, never on the
  ideal colors.

**Status (Phase 2):** see §11 — with five hues the light variant cannot meet these thresholds
inside the contrast range chosen for it; this is recorded as an expected failure and blocks
releases (§13).

## 8. Simulating color vision deficiency (Machado et al. 2009)

A dichromat's perception is approximated by one 3×3 matrix per deficiency. We use the
severity-1.0 matrices from Table 1 of the paper's companion page. They were checked digit by
digit against the authors' page on 2026-11-24. Every row sums to 1 (±10⁻⁶), so greys are
preserved (test).

Example: clay → `#A89A56` and sage `#788C5D` → `#8E855F` under deuteranopia. Their ΔE_OK drops
from 0.159 to 0.077.

**TODO:** the authors' page does not state whether the matrices apply to linear or
gamma-encoded RGB. We apply them to **linear** sRGB, the usual choice in implementations we
know of. This needs confirmation from the paper's text. Also, the Machado model is primarily
validated for protan/deutan anomalies. Its tritan simulation is less established.

Code: `src/engine/cvd.ts`. Test: `test/engine/cvd.test.ts`.

## 9. Alpha compositing and tints

VS Code (Electron/Chromium) blends translucent colors on the **encoded** values:

$$c = \alpha\, c_\text{fg} + (1 - \alpha)\, c_\text{bg} \quad \text{(per channel, gamma-encoded)}$$

**TODO:** confirm with a pixel readback from a real VS Code screenshot (Phase 3).

Example: selection `#5484B4` at α = 42/255 on `#FAF9F5` → `#DFE6EA`. Blending in linear light
would give `#E9EBEC` instead, a visibly different color, so the choice matters.

Because the compositor's own rounding is unknown, every check on a composite takes the **worst
case over all floor/ceil roundings** of it.

**Tint model.** A tint (selection, current line) gets the _smallest_ alpha that makes it
visible: ΔE_OK(composite, surface) ≥ a visibility target (0.06 for selection, 0.015 for the
current line). Text is then solved against every backdrop it appears on, including stacks
such as bg + current line + selection.

The opposite design, where the text is fixed first and the alpha is solved to keep it readable,
is **infeasible**: a comment at exactly 4.5:1 on the bare background leaves no room for any tint
(regression test in `test/palette/palette.test.ts`).

The price: on the bare background, text has more contrast than its minimum (Phase 1: the light
comment was 5.70:1 on `bg` so that it could be 4.50:1 under a selection on the current line).

Code: `src/engine/alpha.ts`, `src/palette/resolve.ts`.

## 10. Optimizing a tint: pay visibility in chroma, not in contrast

WCAG contrast sees only luminance Y; ΔE_OK also sees chroma. A selection that is visible
thanks to _chroma_ costs text contrast nothing; one that is visible thanks to _darkening_ eats
into it. So the selection is not a fixed color: `optimizeTint` (`src/engine/optimize.ts`)
searches hue, chroma, lightness and alpha:

- constraint: ΔE_OK(composite, surface) ≥ 0.06 in **all four visions**, worst case over
  rounding (a tint visible only through chroma could vanish for a tritan viewer — or, per §7,
  for anyone on a thin line);
- objective, light variant: **maximize** the composite's luminance (dark text keeps the most
  headroom);
- objective, dark variant: **minimize** it, but never below the surface (no "holes").

Search: a coarse grid (hue range × L × fraction of the gamut's maximum chroma), then a local
refinement inside the hue range. For each candidate the smallest visible alpha is found by
binary search (`minVisibleAlpha`), which assumes ΔE grows with alpha — the composite moves along
a straight line away from the surface — and is checked against a full linear scan on random
inputs (`test/engine/optimize.test.ts`).

Results (light, ivory surface, all four visions), as the text ceiling — the largest L at which
neutral text still has 4.5:1 on the composite:

| Hue family          | Composite | Text ceiling L |
| ------------------- | --------- | -------------- |
| free optimum (lime) | `#CFFBBC` | 0.533          |
| **warm, h 40–110**  | `#FBEBA1` | 0.524          |
| blue                | `#DEE6F9` | 0.515          |

The warm "highlighter" costs 0.009 L against the unconstrained optimum and keeps the theme warm;
it is the chosen range. In dark, the optimum is a saturated blue/indigo (composite `#131059`):
chroma is almost free in luminance there.

Tints can also be required to stay **distinct from each other** (`distinctFrom`): without it,
the cheapest visible diff tints in light were near-grey darkenings, visible but almost identical
(`#EAEBE7` added vs `#EFEAE7` removed). Now "removed" keeps ΔE_OK ≥ 0.04 from "added" in all
four visions.

## 11. The syntax group: maximin

Syntax colors are solved **together**. Each member gets a finite set of candidates — contrast
targets on the worst backdrop in steps of 0.1 inside the allowed range (light: 4.5–5.0), times
chroma multipliers 0.7–1.3 — each quantized with the rule of §6. Then:

$$
\max_{\text{choice}} \; \min_{\text{pairs},\, \text{visions}} \frac{\Delta E_\text{OK}^{(v)}(a, b)}{\text{threshold}(v)}
$$

The normalized score makes the two thresholds comparable; a value ≥ 1 means every pair passes
in every vision. Algorithm (`maximin`): coordinate ascent (change one color at a time, keep the
change if the minimum improves), plus a joint move on the **active pair** (the pair that sets the
minimum) when single moves stall, plus deterministic restarts from four starting points. Ties are
broken towards the design lightness, so the result is reproducible. Plain `fg` takes part as a
fixed member; clay may move only within an anchor tolerance (ΔE_OK) of its design color.

Coordinate ascent finds local optima; widening the range must never make the result worse, which
exposed a non-monotone frontier in the first version (fixed with nested candidate grids and
restarts).

**Frontier, light variant** (all constraints of the current build: find match as border, diff
tints distinct; margin ≥ 1 = passes):

| Hues        | Clay anchor | Contrast cap | Best margin | Active constraint         | Syntax L    |
| ----------- | ----------- | ------------ | ----------- | ------------------------- | ----------- |
| 5 (Glaze)   | 0.02        | 5.0          | 0.725       | comment–teal (protanopia) | 0.463–0.497 |
| 5 (Glaze)   | 0.02        | 5.5          | 0.796       | comment–teal (normal)     | 0.441–0.503 |
| 5 (Glaze)   | 0.02        | 6.0          | 0.930       | comment–sage (tritanopia) | 0.424–0.496 |
| 5 (Glaze)   | 0.02        | 7.0          | 0.986       | sage–teal (normal)        | 0.386–0.507 |
| 4 (Ink)     | 0.02        | 5.0 – 5.5    | 0.930       | comment–sage (tritanopia) | 0.463–0.496 |
| **4 (Ink)** | **0.04**    | **5.0**      | **1.016**   | comment–sage (tritanopia) | 0.463–0.503 |

With five hues the light variant never reaches 1, even with the cap at 7.0. Four hues pass only
if clay may move ΔE_OK 0.04 from its design color (the Phase 2 request was ≈ 0.02). These are the
two directions of the Phase 2 checkpoint. For reference, Phase 1 syntax in light spanned
L 0.38–0.50; now 0.46–0.50.

## 12. Workbench coverage

`data/vscode-colors.json` lists every color key of the pinned VS Code version (1.147.0, 1010
keys) from three sources: `registerColor` calls in the sources, the terminal's ANSI map, and the
`contributes.colors` of built-in extensions. Each default is classified **literal** (a fixed
color), **derived** (computed from other keys) or **none**. The classification is conservative:
"derived" only if every identifier in the expression is another registered color.

`npm run coverage` then marks each key: set by us; inherits (derived, transitively, only from
keys we set); none; or **leak** (a literal default reaches the screen, directly or through a
chain). Leaks and unknown keys (typos) fail the build.

## 13. Release gate

An expected failure (`it.fails`) documents a known violation instead of hiding it, but a release
must not carry one: on every `v*` tag CI runs `scripts/release-gate.ts`, which fails if any test
declares an expected failure or a non-empty `KNOWN_INFEASIBLE` set.

---

## Sources

- W3C, _Web Content Accessibility Guidelines (WCAG) 2.2_: definitions of "relative luminance"
  and "contrast ratio"; SC 1.4.3, 1.4.6, 1.4.11. https://www.w3.org/TR/WCAG22/
- IEC 61966-2-1:1999, _Default RGB colour space — sRGB_.
- B. Ottosson, "A perceptual color space for image processing", 2020.
  https://bottosson.github.io/posts/oklab/
- W3C, _CSS Color Module Level 4_, section "Gamut Mapping" (chroma reduction in OKLCH,
  JND = 0.02). https://www.w3.org/TR/css-color-4/
- G. M. Machado, M. M. Oliveira, L. A. F. Fernandes, "A Physiologically-based Model for
  Simulation of Color Vision Deficiency", _IEEE Transactions on Visualization and Computer
  Graphics_ 15(6):1291–1298, 2009. Matrices:
  https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html
- **TODO (unverified):** R. C. Carter, L. D. Silverstein, "Size matters: Improved
  color-difference estimation for small visual targets", _Journal of the SID_, 2010.
