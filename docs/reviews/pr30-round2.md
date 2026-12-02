# PR #30 review (Opus, round 2)

Target: feat/line-l1b @ 858ca98053225d598c074de3b3675793d4c6b9e4

## Conclusion
All round-1 findings are resolved, checked by behaviour. The full-height `eyeOutsideFace` holds: 0/2048 on the PR's sweep, and 0 violations over 2300 random in-range characters (all head and eye fields, edges and interior, lashes on and off). `lineNormalize` is idempotent on all of them, always terminates (at most 49 steps against a guard of 100), and never breaks `mouth.y ≥ eyes.y + 28`. typecheck, lint, test (128/128), golden and `measure --check` (18/18) pass locally, the PR is MERGEABLE, and all 4 CI jobs are green. **converged: yes** (no Blocker or Major). Two Minors remain. The more important one: the bounding-box-over-full-height rule plus the gap→w→h→y order over-corrects a lot. The built-in a and b already fit when every drawn point is checked against the face width at its own height, but their eyes still move in. Some in-range eyes lose half their height. The owner should see this at the L1 checkpoint.

## Previous round
- M1: resolved. Ran the repro: with `lineNormalize` skipped, `eyeOutsideFace` fires; `lineValidate` is `[]` in all 4 expressions. `measure --check` reports 0/2048. A random sweep (seeds 7 and 99, 2300 characters) finds 0 violations and 0 idempotence failures.
- m1: resolved. A 90° V throws. Probe: corners of 20–60° at 51 positions × 3 lengths (408 accepted, 642 thrown). The densely measured drawn thickness of every accepted shape is ≥ 2.896 for `max 3`, i.e. about max·cos 15°. The `cos < 0.866` check uses only the dot product and `Math.sqrt`, and cos 30° = 0.86603, so the threshold is right. Over 600 random characters × 4 expressions, the eyes and ears never throw, and the minimum taper width is 2.8 (at the D6 limit).
- m2: resolved. The boundary test passes at the limit and fails at limit + 0.1. With `−4` changed to `+4`, the test fails (per the PR's mutation table; not re-run).
- m3: resolved. The lower lid is `subpathByArc` 0..0.5 of the opening's lower line (`flatten` ignores the `Z`, so the half is a true half), shifted down 1.5. With the end moved to 0.65, the m3 test and 10 goldens fail.
- m4: resolved. The dot is at `icy(−ry·0.12)`, below the big highlight (`−ry·0.38`). The test pins its position and that it is lower.
- m5: resolved. Merged with main. The status line keeps PR #29's clause and adds the L1a clause. `mergeable: MERGEABLE`, and the 4 CI checks pass. `git merge-tree` against the current main is clean.
- n1: resolved. `eyesTouch` also checks for an edge that crosses CX. Only one of the two new clauses is tested (see n1 below).
- n2: noted for the owner checkpoint (no change, as the spec says).

## Findings

### m1 (Minor): the full-height bounding-box rule over-rejects, and with the gap→w→h→y order `lineNormalize` shrinks eyes far more than needed, including the built-in a and b
- Evidence (ran): `eyeOutsideFace` compares the box's outer x, which comes from the flick or outer corner near the top, with the face width at the box's bottom. The box's bottom is the `surprise` lower lid near the eye's middle (box 119..182 for a), where the jaw has already narrowed. These points never sit at the same height. I checked every drawn path point against `faceHalfWidth(y) − 4` at that point's own y. On that check, the built-in a fits with a margin of 1.1 and b with 3.1, at the public `gap 42`. Yet `lineNormalize` moves a to `gap 38` and b to `gap 40` (the PR discloses this change to the goldens). Because the order lowers `eyes.h` all the way to 13 before `eyes.y` moves, the change is large wherever the jaw is low. Examples:
  - a's eyes (w25 h23 y20 gap42) on `cheek 80, jaw 0, chin 90` become `36/18/18/20` (gap/w/h/y). Raising y first would give `38/19/23/14`.
  - On `cheek 74, jaw 0.5, chin 90` they become `36/18/16/20` (`36/18/23/14` with y first).
  - Over 2300 random in-range characters, `eyes.h` drops for 16% (up to 13 steps, 26→13) and `eyes.y` moves for 7%.
  The result is always valid, so this is safe-side over-rejection. But it silently changes the look of in-range characters, and of a and b. ADR 0004 "影響" expects such changes to be visible and stated, and the PR's "範囲: 変更なし" understates them.
- Fix: maintainer and owner decision. Options:
  - (a) Check each drawn outline point, or each y band, against the face width at its own height instead of the box's outer x over the whole height.
  - (b) Move the `eyes.y` step before `eyes.h`.
  - (c) Keep the rule, and show the owner a/b before and after plus a few low-jaw characters at the L1 checkpoint.

### m2 (Minor): two new code paths survive mutation in the unit tests and the goldens
- Evidence (ran, reverted):
  - Deleting the `eyes.h` step from `lineNormalize` leaves all 40 `test/line-*.test.ts` tests passing and the goldens matching. Only the CI `measure --check` sweep catches it (144/2048 broken, e.g. `head {cheek 74, chin 96, jaw 0, chinW 0}`, `eyes {w 18, h 26, tilt −8, iris 0.6, y 14, gap 36, lashes true, lidW 4.5}`).
  - Changing the corner threshold `0.866` to `0.5` (60°) also passes every test and golden, because the only corner test is a 90° V.
- Fix: add a unit test with the combo above (`lineValidate` is `[]`, and `eyes.h` drops). Add a corner pair: about 40° throws, about 20° passes.

### n1 (nit): the `right.left < CX` clause of `eyesTouch` is untested
- Evidence (ran): deleting it leaves all tests passing. The n1 test only has the left box crossing CX.
- Fix: add the mirrored case.

### n2 (nit, owner checkpoint): `eyes.y` moves up to 11 steps, not 10
- Evidence (ran): `head {cheek 74, chin 90, jaw 0, chinW 0}`, `eyes {w 18, h 26, tilt −8, iris 1.2, y 28, gap 37, lashes true, lidW 7.5}` normalizes to `y 17` (28→17), with `h` already at 13. The PR's "最大 10 刻み" comes from the 2048 sweep, which holds `head.chin` at a's 96 and never tries chin 90. The eyes then sit 11 units higher, and at half height. The owner should judge this together with m1.
- Fix: correct the number in the PR body. Optionally add `head.chin` to `lineEyeRanges`.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 2 / nit 2)
