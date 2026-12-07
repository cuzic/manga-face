# PR #32 review (Opus, round 1)

Target: feat/line-l1c @ 76fde71932768f713a899c6c33639f0d59976775

## Conclusion
The relative taper encoding is exact (all 306 line-golden paths read back to the same 0.1 points across the Q3 rewrite), the brow `d` matches the coloured one, the colour goldens are byte-identical, and CI plus the four local gates are green. But the new mouth check reads the face width only at the mouth line, so `lineValidate` passes faces whose laugh/smile mouth hangs below the jaw over the neck. That undercuts the `head.jaw` 0.25 low end and the Issue #26 closure, which both depend on that check. Also, the brow paper underlay is painted over the eyes and erases eye ink, the blush leaves the face on low jaws, and four of the six new checks can be deleted without any test failing. converged: no.

## Previous round
First round; nothing to carry over.

## Findings
### B1 (Blocker): `mouth-outside-face` checks only the face half-width at the mouth line y, so laugh/smile mouths that hang below the jaw corner are drawn outside the face while `lineValidate` is empty
- Evidence (ran): character a with `head {cheek 96, chin 98, jaw 0.25, chinW 0}`, `mouth {w 32, y 58}` gives `lineValidate(c) = []` and `lineNormalize` leaves the mouth unchanged. The laugh `open` mouth spans x 106.6..193.4, y 190.2..223.8, and its point (182.6, 207.3) is 32.6 from CX where `faceHalfWidth` is 18.1. The face narrows from 43 at y 200 to 18 at y 205. Rendered at 3x, the ink mouth hangs over the neck, and the smile taper crosses the jaw line. I checked every drawn mouth point (plus 1.8 outline for closed shapes) against `faceHalfWidth` at that point's own y, over the same 2048 `lineFeatureRanges` combos after `lineNormalize`: **192 combos have mouth points outside the face outline (laugh 192, smile 64), all at jaw 0.25**, and every one has an empty `lineValidate`. Cause: `src/line/validate.ts` `lineMouthViolations` and `src/line/params.ts` `mouthBad` both use `faceHalfWidth(face, CY + mouth.y)` for the whole box. That follows the spec's wording, but the drawn `open`/`o` shapes extend 24–33 units below that line. So the reported "0/2048", the choice of 0.25 as "the smallest jaw with 0 violations", and `Closes #26` (Issue #26 is "the mouth leaves the face") all rest on a check that cannot see this defect. The Issue #26 test only checks character a, where the slack happens to stay positive.
- Fix: check every drawn mouth point at its own height (`faceHalfWidth(face, p.y) − 6`, as `eyeOutsideFace` does for the eyes; outline half included), use the same test in `mouthBad`, add this repro as a test, then redo the `head.jaw` low-end search and the sweeps.

### M1 (Major): the brow paper underlay is painted on top of the eyes and erases eye ink wherever a brow sits within 2.75 of the lid (allowed by `brow-into-eye`'s +1 and targeted by `lineNormalize`)
- Evidence (ran): character a with `eyes {w 18, h 13, tilt -8, y 14, gap 38}`, `brows {thick 4, dy 8}`, `head {cheek 74, chin 90, jaw 0.25, chinW 0}`, neutral. Rendered in Chromium at 6 px/unit, 198 ink pixels become paper compared with `noBrowUnderlay: true`, and the top of the double-lid line is visibly cut flat. Geometrically, eye ink outline points lying 0.75–2.75 from the brow lens (inside the paper band of the 5.5 underlay but outside the 1.5 ink outline) occur in **256 of the 2048 `lineFeatureRanges` combos** after `lineNormalize`. a/b/m are not affected. `src/line/fragment.ts` puts `bL.underlay` after `eyes.svg`, and nothing clips it. ADR 0004 D1 says the underlay is invisible on paper and acts only on lock lines. The coloured renderer draws its skin-side brow keyline before the eyes (`src/fragment.ts`, `skinBrowKey`), so this is a regression. Neither the underlay census nor any test looks at it.
- Fix (a spec decision, because it changes the "directly before the brow" structure): emit the underlays below the eyes (after the face, and later the fringe), or clip them off the eye shapes. Then add a pixel or geometry test that the underlay never changes eye ink across the sweep.

### M2 (Major): the cheek slashes leave the face outline on low-jaw faces, and no check sees it
- Evidence (ran): the slashes are drawn at `CX ± (cheek − 34) + i·7 − 8`, y CY+44..54, whatever the face width there. Sweeping cheek {74,80,86,90,96} × jaw {0.25,0.4,0.6,0.8,1} × chin {90,98} × chinW {0,16} after `lineNormalize`: 23 of 100 heads have a slash point (with its 1.5 stroke half) outside `faceHalfWidth` at that y. The worst is −17.2 at cheek 90, jaw 0.25, chin 90; at jaw 0.4 it is still −1.7..−3.9. In the B1 render the laugh/smile slashes cross the jaw line onto the background. `lineValidate` has no blush check, so the smile/laugh grids pass.
- Fix: add a `blush-outside-face` check (every slash endpoint within `faceHalfWidth(y) − 1.5`), and either place the slashes from the face width at their own y or extend the normalization. The spec fixes the positions, so this needs Claude's decision.

### M3 (Major): four of the six new invariant checks have no test that fires them
- Evidence (ran, then reverted): with `pnpm test`'s line tests plus golden, deleting each of these in `src/line/validate.ts` leaves **0 failures**: `mouth-near-eyes` (the stop condition the Q2 normalize relies on), `mouth-reaches-chin`, `mouth-anchor`, `brow-outside-head`. Only `mouth-outside-face` and `brow-into-eye` have the "fires without normalize" tests. The sweeps can't catch a deleted check, because removing a check only makes them greener.
- Fix: add, for each code, a geometry that fires it without `lineNormalize` (for example the `jaw 1, mouth.w 48, eyes.y 28` surprise combo for `mouth-near-eyes`) and one that clears it at the boundary, like the existing brow and mouth bite tests.

### m1 (Minor): the feature-pixel check has no demonstrated failure mode at L1
- Evidence (read): every L1 feature line sits inside the opaque paper face, so the white and `#f1e3d3` backgrounds never neighbour a feature pixel. The background axis is vacuous, and ink against either background is about 13:1 anyway. `judgeLinePixels` is tested only on synthetic numbers. No run shows `lineFeaturePixels` itself can drop below 85% (for example, a feature placed on an ink patch). This is allowed by ADR 0004 D6 (no pixel control until L2), but it is not stated.
- Fix: run one throw-away control (for example, the mouth over an ink-filled rect) that falls below 85%, record it in the PR body, and say in the tool comment that the background axis becomes meaningful only from L2.

### m2 (Minor): the `head.jaw` low end of 0.25 is an input-compatibility change for the switch, and nothing records it
- Evidence (read): `LINE_RANGES['head.jaw']` is `[0.25, 1, 0.05]`. At the switch it becomes the public range, so a currently valid JSON with jaw 0..0.2 will report `range`, and `randomCharacter` will need the new low end. ADR 0004 D1/D3 promise that existing JSON keeps validating. The PR has no Open question and no ADR note (the ADR is out of scope here). Also note that B1 may move this value.
- Fix: record the narrowing and its compatibility effect in the ADR 0004 status line at merge (or state that the switch's `normalize` lifts old values without reporting them).

### m3 (Minor): the brow PROVENANCE row describes the wrong origin
- Evidence (read): after the revert, `lineBrow` is the coloured `browSvg` geometry verbatim (same `d`, pinned by the same-d test). The row still says "verbal spec distilled by Claude from a private prototype…". The clean-room fill-in at review time should say it reuses the coloured renderer's brow (`values reused from the coloured renderer at a6b16db`, ADR 0004 D2).
- Fix: when the clean-room check fills in the row, state the reuse.

### n1 (nit): the colour test only recognises `#rrggbb`
- Evidence (read): `test/line-mouth.test.ts` "line fragments use only the three line colors" matches `/#[0-9a-f]{6}/`, so `rgb(...)`, `#000` or named colours would pass. The current goldens contain none.
- Fix: also reject any `fill=`/`stroke=` value that is not `none` or one of the three constants.

## Verdict
converged: no (Blocker 1 / Major 3 / Minor 3 / nit 1)
