# PR #30 review (Opus, round 1)

Target: feat/line-l1b @ 273768607a59a8440982a46ac3c1690a32ab0a7b

## Conclusion
The eye geometry follows the verbal spec closely: the opening, the 3-layer iris, the highlights, the lid with `grow`, the flick, the double lid, the closed arc, the draw order and the 3 colors all match. Determinism, purity, the coloured goldens (unchanged), the size limit (max 8297 B over ~1800 sampled characters) and D6 on the shipped eye tapers (reported min 2.8; the densely measured min inside the 20–80% middle is no lower) all hold. typecheck, lint, test (123), golden and `measure --check` (18/18) pass locally. **converged: no**, for one reason: the eye invariant is checked only at the eye-centre height. In-range characters whose eyes visibly leave the face through the jaw pass `lineValidate` with an empty result, including 256 of the PR's own 2048 sweep combos.

## Previous round
None (round 1).

## Findings

### M1 (Major): an eye can leave the face below the eye line while `lineValidate` (and the 2048 sweep) report nothing
- Evidence (ran): character a with `head {cheek: 74, chin: 90, jaw: 0, chinW: 16}` and `eyes {w: 18, h: 26, tilt: 3, iris: 0.8, y: 28, gap: 46, lashes: false, lidW: 5.5}`. Every value is in range, and `lineNormalize` changes nothing. `lineValidate(c)` is `[]`. In `surprise`, the lower part of the right eye (opening and lower lid, around (200.3, 194.9), i.e. CY+55) is 34.3 units outside the face outline at its own height: `faceHalfWidth` there is 16.0, against the 69.0 limit taken at CY+28. In `neutral` it is 11.5 outside. A Chromium render shows the lower lids hanging below the jaw line. The same per-point check over the PR's own `lineEyeRanges` combos finds **256/2048** combos with a drawn eye point outside the face at its height (362 within 4 of the edge), but the tool reports 0/2048. Cause: `src/line/validate.ts` `lineEyeViolations` and `src/line/params.ts` `eyeOverflow` compare the box's outer x with `faceHalfWidth(face, CY + eyes.y) - 4` only. The box now spans up to about ±30 vertically (`surprise` `hMul 1.25` × `eyes.h` 26), and the jaw narrows fast below the eye line. ADR 0001 D2 #4 asks for "the face width at that height", and ADR 0004 L1 asks for the eye invariant to hold over the head/eye grid. The coloured `validate` (src/validate.ts:78) has the same blind spot, but it is pre-existing and out of scope here. The task spec literally said "`faceHalfWidth(目の高さ) − 4`", so the implementer followed the spec, and the gap is in the spec.
- Fix: decide with the maintainer, then check the outer edge against the face width over the eye's vertical extent (for example, the minimum of `faceHalfWidth` at the box's top, centre and bottom, or per drawn point), use the same rule in `lineNormalize` (lower `gap`/`w`, or narrow `eyes.h`×`eyes.y` in `LINE_RANGES` if that does not suffice), and add the combo above as a regression test.

### m1 (Minor): taper `widths` midpoint sampling misses a corner pinch that falls between samples; the V regression test pins only one corner position
- Evidence (ran): the same V shape (90°, `{max: 3, tip: 1, rampIn: 0.2, rampOut: 0.2}`) with the corner moved along the line. With total length 68 and the corner at 0.39/0.43/0.44/0.56/0.57/0.61 of the length, `min(widths)` reports 2.8, but the drawn thickness measured densely over t ∈ [0.23, 0.77] is 2.51–2.62. With length 400 and the corner at 0.49/0.51, it reports 2.8 against a true 2.31. The PR's test only checks the symmetric V, where a sample happens to land near the corner (`[3,3,3,3,2.5,2.5,3,…]`). The shipped eye tapers are smooth, so D6 holds for this PR's output (dense min over ~3400 characters × 4 expressions inside the middle ≥ 2.8; the only dips, 2.77–2.79, are at the t = 0.2/0.8 ramp ends that Q1 deliberately excludes). This is a measurement gap for L1c/L2 parts with corners (pr25-round3 m1 is only partly closed).
- Fix: add a test with an off-centre corner (for example, the corner at 0.44 of the length). Either measure at every resampled point in the middle (ADR 0004 D6 says 10 points, so ask the maintainer first) or document the limitation in the `taper` doc comment.

### m2 (Minor): the `eye-outside-face` threshold is not pinned; shifting the limit by 8 units survives every line test
- Evidence (ran, reverted): changing `src/line/validate.ts` `faceHalfWidth(face, CY + ch.eyes.y) - 4` to `+ 4` leaves all 35 tests in `test/line-*.test.ts` passing. The "check itself bites" test uses a case that overflows by far more than 8. The goldens do not cover `lineValidate`.
- Fix: add a boundary test, such as a hand-built geometry whose outer edge is 0.5 inside the limit (no violation) and 0.5 outside (violation), or assert the numbers in the message (`(far > limit)`).

### m3 (Minor): the lower lid is not "the outer half of the opening's lower line, shifted down 1.5"; it reuses the coloured lower-lid curve and runs 80% of the way across
- Evidence (read + render): `src/line/eyes.ts` builds the lower lid from the coloured `inkLine` control points (`0.8/0.95/0.7·b`, ending at `x = −a·0.6`), not from the opening's `lowerSegs` (`0.85/0.95·b`, `−a·0.5`). So it starts at `P(a·0.9, 2.5)` regardless of tilt, ends 60% of the half-width past the centre, and in `surprise` floats visibly below the opening (a-surprise and m-surprise goldens). The spec asks for "目尻側の半分 … 中ほどまで" and says not to change the stated numbers. The PR lists this as the reading R1, but R1 was not among the questions answered in the Issue #28 follow-up.
- Fix: either take the opening's lower line from the outer corner to about its midpoint (`subpathByArc`-style on `lowerSegs`) and shift it down 1.5, or put R1 to the maintainer/owner as an Open question before merging.

### m4 (Minor): the dot highlight sits above the big highlight's centre, not below it, and the PR body's rationale says the opposite
- Evidence (read + golden): the dot is at `icy(−ry·0.45)` and the big highlight centre at `icy(−ry·0.38)`. In SVG, y grows downward, so the dot is higher. In `goldens/line/a-neutral.svg` the right eye has the big highlight at cy 154.4 and the dot at cy 152.9. The spec said "大のハイライトの下、瞳の上の縁の外寄り", and the PR body says the chosen point is "大ハイライト中心より下". The coordinates were approved in the Q2(3) answer, so the code matches the approval but the stated reason is false.
- Fix: correct the PR body. If "below" was the intent, ask the maintainer whether to move the dot (for example, to `−ry·0.3`, still within the pupil's upper part).

### m5 (Minor): the PR conflicts with main (ADR 0004 status line), so CI has not run on it
- Evidence (ran): `gh pr view 30` shows `mergeable: CONFLICTING` and an empty `statusCheckRollup`. `git merge-tree` reports a conflict in `docs/adr/0004-line-art-renderer.md` line 3, because PR #29 appended its own clause to the status line.
- Fix: `git pull --no-rebase origin main`, keep main's PR #29 clause, append "段 L1a 実装済み(PR #25、2026-12-02)" after it, push, and confirm that CI passes on Node 22 and 24.

### n1 (nit): `eyes-touch` cannot see a box that straddles CX
- Evidence (read): `near = min(|right − CX|, |left − CX|)`. A left-eye box spanning CX−49..CX+9 gives near = 9, so there is no violation even though the eyes overlap. This cannot happen within `LINE_RANGES` (the smallest inner edge is about gap 36 − 1.08·28 − 1 ≈ 4.8), and the public check has the same form, but `lineEyeViolations` is exported for unnormalized geometry.
- Fix: also flag when `left < CX < right` for either box.

### n2 (nit, for the owner checkpoint): with `lookY 3` on top of the squinted opening, the `smile` pupil is almost entirely clipped
- Evidence (render): in the a-smile and b-smile goldens, only the top of the iris rim and the highlights show. This is the look ADR 0004 D4 asks for ("瞳を少し下げ"), but the owner should see it at stage size.
- Fix: none required; note it in the L1 checkpoint gallery.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 5 / nit 2)
