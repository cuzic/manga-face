# PR #25 review (Opus, round 1)

Target: feat/line-l1a @ ee6e4d2c04e7d1a3fc36b739341aac28351bb3aa

## Conclusion
The scaffolding is sound. It has three colours, paper-backed fills and the D1 layer order. Every stroke is at least 2.8 wide. `src/line` stays out of `src/index.ts`, the coloured goldens and `GENERATOR` are untouched, and purity now covers every subdirectory (the bundle test too). The five `measure --check` line criteria pass in CI. One Major remains: the ear's inner taper line is drawn completely under the face's paper fill, so it never shows. It is also the only taper in L1a, so the D6 taper minimum-width check measures invisible geometry. converged: no.

## Previous round
None (round 1).

## Findings
### M1 (Major): the ear's inner line (the only taper in L1a) is fully hidden by the face, so the output silently lacks a part the spec draws and D6's taper width check measures nothing visible
- Evidence: `src/line/body.ts:18-24` puts the inner arc at `ex - s*3 … ex - s*5.5`, which is on the face side of the ear centre (`ex = CX ± cheek`). `src/line/fragment.ts:146` then paints `faceSvg` after the ears (the Q2 order). At y = CY+7…CY+21 the face outline sits at about x = CX ± cheek (`faceSegs` c1/c2 at `CX ± W`). I ran a point-in-polygon test of every taper vertex against `flatten(faceSegs(head))` for a, b and m (both ears each): 50/50 vertices are inside the face in every case. So the arc lies under the face's opaque paper fill and its 4.2 outline, and it does not appear in any of the three `goldens/line/*.svg`. `Line art minimum width` reports `tapers >= 2.8: min 3.2 (240)`, and all 240 of those samples belong to these hidden arcs. The cause is a conflict between the spec ("耳の中心から内寄り") and the Q2 answer (ears behind the face). The PR does not flag it as an Open question.
- Fix: write this up as an Open question for the spec owner rather than choosing a placement. One option is to mirror the arc into the visible outer half of the ear (`ex + s*3 … ex + s*5.5`). Then add a test that every taper vertex lies outside the face polygon, so a hidden taper fails.

### m1 (Minor): no test catches removing the `line-top` check
- Evidence: I replaced `if (top < 23)` with `if (false)` in `src/line/validate.ts:9`, and all 103 tests plus the measure grid still pass. `Line art top anchor` reads `declaredTop` directly, not `lineValidate`. Today `top` is the constant 31.4, so no input can reach the check. The PR's `HEAD_R + 90` mutation shows that the check fires, not that a test guards it.
- Fix: make the threshold testable, for example with a small exported `lineTopViolations(top)` that `lineValidate` uses. Test it with 22.9 (violation) and 23 (none).

### m2 (Minor): keeping the `palette` group is untested
- Evidence: I dropped `|| v.group === 'palette'` from the filter at `src/line/validate.ts:8`, and `test/line-*.test.ts` still passes 15/15. With that mutation, `lineValidate` returns `[]` for `palette.skin = 'zzz'`, where `validate` reports `palette/palette`.
- Fix: add a test where a bad palette slot yields `palette/palette` from `lineValidate`.

### m3 (Minor): the narrowed provenance ban now skips the Part and Resemblance-check columns too, and the line-art rows are not required
- Evidence: in `test/provenance.test.ts:24-26` only `cols[2]` (Written by) and `cols[4]` (Method) are checked. I changed the Part cell to `line-art taper traced from a reference image (...)`, and the test still passes 3/3; the same text in Written by fails, as it should. The spec only asked to exempt the Referenced column. Separately, the first test's required-parts list does not include the line-art rows, so deleting them goes unnoticed.
- Fix: ban the phrases in every column except `cols[5]` (Referenced). Add `line-art face outline` and `line-art taper` to the required-parts list.

### m4 (Minor): `taper` does not validate `tip`, and `widths` is computed from the formula rather than measured from the emitted shape
- Evidence: `taper(straight, {max: 4, tip: NaN, …})` returns `d: "MNaN NaN…"`. `max: Infinity` also passes the guard and produces NaN/Infinity coordinates. `widths` (`src/line/taper.ts:130`) re-evaluates `widthAt`, so a bug in the offset (for example `w/4`) would leave `Line art minimum width` passing; only the goldens would catch it. Degenerate centerlines (zero length, a single `M`, duplicate points, a U-turn) produce finite output with no NaN. Sharp corners self-overlap on the inner side, which nonzero fill tolerates.
- Fix: require finite `max` and `0 <= tip <= max`, with the usual one-line error. Optionally derive `widths` from the distance between the left and right offset points at the 20–80% samples.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 4 / nit 0)
