# PR #25 review (Opus, round 2)

Target: feat/line-l1a @ 3425e55c368ca903d8856739d96f5735c8c8edfc (reviewed range 974f9c403488e74066327ffe4a65e8d38c355b15..3425e55c368ca903d8856739d96f5735c8c8edfc)

## Conclusion
All five round-1 findings are fixed as the round-1 spec asked, and each new test fails under the mutation it targets. The four DoD commands, all 16 `measure --check` rows and CI (head 3425e55) pass. The coloured goldens and the files at the `src/` root are untouched. One Major remains, and it comes from the spec's own coordinates. The moved ear inner line now sits outside the face, but its middle runs into the ear outline. At gallery size it reads as a thicker black crescent on the ear outline, not as a separate inner line. No test checks that the line stays inside the ear. converged: no.

## Previous round
- M1 (inner line hidden under the face): resolved as specified. I rasterised the goldens in Chromium and the arc is visible. The nearest taper edge is about 1.5 units outside the face stroke's outer edge for a, b, m and the cheek/jaw range ends (74/0, 96/1). Moving the arc back to the old inner position fails the new test (`a/left: 0/50`) and the golden test. A new problem in the new position is reported as M1 below.
- m1 (`line-top` untested): resolved. `lineTopViolations(22.9)` and `(23)` are tested. Gap remaining: see m2.
- m2 (`palette` group untested): resolved. Dropping `|| v.group === 'palette'` fails `a bad palette slot keeps the palette group`.
- m3 (provenance ban too narrow, line rows not required): resolved. The check covers cols 1–4 and 6, which skips only Referenced (cols[5]). Putting `traced from` in the line-art taper Part cell fails the test. Both line-art rows are now in the required list.
- m4 (taper inputs, formula widths): resolved as specified. `tip: NaN`, `max: Infinity` and `tip > max` throw with one-line guidance, and `widths` comes from the emitted left/right points. Gap remaining: see m1.

## Findings
### M1 (Major): the ear inner line merges with the ear outline, so the ear shows a thick crescent instead of an outline plus one inner line (ADR 0004 D2 「耳は輪郭の外に、内側の線 1 本」)
- Evidence: the ear is `ellipse cx=ex rx=9 ry=15` with stroke `EAR_W = 3.6`, so at y = CY+14 the stroke's inner edge is at ex+7.2. The taper's centre bulges to ex+6 there with half-width 1.6, so its outer edge is at ex+7.6, overlapping the outline by 0.4. I sampled every vertex of the emitted taper against an inset ellipse (rx 7.2, ry 13.2). The worst overlap is 0.57, and the result is the same for a, b, m and for cheek/jaw at both range ends, because the arc moves with `cheek`. At the ends (y = CY+4 and CY+24) the clearance is only about 0.2. A Chromium render at 2x (and a 10x crop of the left ear for a and m) shows a solid black band from the taper to the ear outline. No white line separates them, so the part reads as a thicker outline rather than "an inner line". The visible strip of the ear is narrow: about 5.1 units between the face stroke's outer edge (cheek+2.1) and the ear stroke's inner edge (cheek+7.2). A 3.2-wide line with the spec's bulge does not fit in it. This also means the D6 `tapers >= 2.8: min 3.1` row measures a line that does not appear as its own line. No test catches this: moving the arc to `ex + s*9 … ex + s*13`, entirely on or outside the ear ellipse, fails only the golden test. The new test only checks "a majority outside the face".
- Fix: this is a geometry choice for the spec owner (the round-1 spec fixed the coordinates), so the implementer should not choose it. Options: narrow and re-centre the arc (for example `max` 2.8 with the centre near cheek+4.6 and no bulge), shorten it in y, or widen the ear's visible half. After the choice, add a test. For a, b, m and the cheek/jaw range ends, every taper vertex must sit at least about 0.5 units inside the ear stroke's inner edge and outside the face stroke's outer edge. Moving the arc outward (the `+9 … +13` mutation) must fail it.

### m1 (Minor): the "measured" taper widths are the distance between paired offset points, not the drawn width, so a collapsed shape still reports full width
- Evidence: I swapped the normal for the tangent in `src/line/taper.ts` (`left = p + t·w`, `right = p − t·w`). The emitted shape then has zero area (`M0.5 0L5 0L9.5 0…`, every y = 0), but `widths` is still `3.9, 4, 4, …`. Only the golden test fails. A U-turn centreline (`M0 0 L50 0 L0 1`) gives a self-overlapping blob, yet the widths stay 3.2–4. The behaviour matches the round-1 spec's wording (「左右にずらした 2 点の距離」), and the shipped tapers are fine, so this is a test gap in the measurement and not a wrong output.
- Fix (optional, or defer to L1b, where eyelid and brow tapers get sharper turns): measure perpendicular to the local centreline direction. That is the left–right distance projected on the normal, which is zero for the tangent mutation. Add a test that the tangent mutation fails.

### m2 (Minor): nothing checks that `lineValidate` calls `lineTopViolations`
- Evidence: I deleted `out.push(...lineTopViolations(top));` from `src/line/validate.ts`, and all 107 tests and the measure grid still pass. `top` is the constant 31.4 in L1a, so no input reaches the check through `lineValidate`. This is harmless today, but L2 makes `top` depend on the hair.
- Fix: in L2, when `top` starts to vary, add a `lineValidate`-level test whose hair crosses y = 23. Until then, a one-line comment in the test is enough.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 2 / nit 0)
