# PR #30 review (Opus, round 3)

Target: feat/line-l1b @ 7472a4b5176f0ec85965d0f962804feae103d290

Scope: only the commits after round 2 (7f281ae..7472a4b: 19177db, 721cad6, 7472a4b).

## Conclusion
Round-2 m1, m2 and n1 are resolved, checked by behaviour. The new per-point `eyeOutsideFace` covers every drawn eye point, and nothing escapes it: over 800 random in-range characters (all head and eye fields plus `mouth.y`, edges weighted, lashes on and off), `lineValidate` has no eye violation, and a denser check (4 samples along every edge between consecutive points, all 4 expressions) finds no drawn point past `faceHalfWidth − 4` (worst −0.017). `lineNormalize` is idempotent there, keeps `mouth.y ≥ eyes.y + 28`, never lowers `eyes.h`, and moves `eyes.y` at most 6 steps (8 on the 4096 sweep). The built-in a/b/m are no longer moved, and the 8 regenerated line goldens change only the eye elements, shifted outward by 4 (a) and 2 (b) units to `gap 42`. Everything else is byte-identical. typecheck, lint, test (131/131), golden and `measure --check` (18/18, eye ranges 0/4096) pass locally. All 4 CI jobs are green, and the PR is MERGEABLE. **converged: yes**. One Minor remains: no test pins the new y-before-h order, which was the point of round-2 m1.

## Previous round
- m1: resolved. Built-in a/b/m `eyes` stay the same after `lineNormalize` (test, and the goldens are back at `gap 42`). The order is gap→w→y→h. The ADR sentence is changed. `head.chin` is in the sweep (4096 combos, 0 broken; `eyes.y` moves up to 8 steps; `eyes.h` never moves). Mutation: changing `far` to the box's outer x (max over all points) makes 2 tests fail.
- m2: resolved as specified. With the threshold changed `0.866`→`0.5`, the 45° test fails. The `eyes.h` step has no test, and the PR says why: no swept or random combo reaches it. I confirmed this. My 800 random characters never lowered `eyes.h`.
- n1: resolved. Deleting `right.left < CX` makes the new mirrored test fail.
- n2: the PR body now reports a maximum of 8 steps (28→20) under the new rule, with `head.chin` swept. This is still for the owner checkpoint.

## Findings

### m1 (Minor): no test pins the y-before-h order in `lineNormalize`, and reverting it silently cuts eye height
- Evidence (ran, reverted): I swapped the `eyes.y` and `eyes.h` lines in `src/line/params.ts` back to the round-2 order. All `test/line-*.test.ts` tests and the golden test still pass, and the eye-range sweep stays 0/4096, because it checks validity, not which field moved. The output still changes. `head {cheek 74, chin 90, jaw 0, chinW 0}`, `eyes {w 18, h 26, tilt −8, iris 0.6, y 28, gap 36, lashes true, lidW 4.5}` normalizes to `gap 36 / w 18 / y 20 / h 26` at HEAD, but to `y 28 / h 15` with the mutant. That is the over-correction round-2 m1 was about, and it would come back unnoticed.
- Fix: add a unit test with that combo: after `lineNormalize`, `eyes.h` is 26, `eyes.y` is 20, and `lineValidate` is `[]`.

### n1 (nit): the "worst point" test cannot tell the worst point from the first violating point
- Evidence (ran, reverted): I removed `&& (!worst || far - limit > worst.far - worst.limit)` so the function returns the last violating point instead of the worst. All tests pass. In the new assertion, the first point (`CX + 1`) never violates, so the only violating point is also the worst one.
- Fix: put a smaller violating point after the larger one, e.g. `[[CX + limit + 0.5, y0], [CX + limit + 0.2, y0]]`, and assert `far ≈ limit + 0.5`.

### n2 (nit): no test pins which parts feed `points`, and the lower lid, double lid and closed arc never bind
- Evidence (ran, reverted): dropping `lower.points`, `dbl.points` or the arc's `closed.points` from `points` passes every test, and the sweep stays 0/4096. Dropping the flick or upper-lid points is caught. So far these parts always sit inside the lid and flick, so behaviour is correct today. But a later shape change (L3 eyes, a lower lid that reaches further out) would not be guarded.
- Fix: optional. Add a test that each `taper(...).points` of the eye is contained in `lineEye(...).points` (or count the points).

### n3 (nit): the edited ADR 0004 D3 sentence now applies "face width at the point's height" to the brow-eye check too
- Evidence (read): `docs/adr/0004-line-art-renderer.md:101` says that both 「目が顔の中」 and 「眉と目の間」 are checked 「跳ねを含めた目の描いた点ごとに、その点の高さの顔の幅で」. The face width has no meaning for the brow-eye gap (L1c). The old wording ("the box including the flick") applied to both checks. The intent for eye-in-face is kept. No other ADR or README text refers to the old box rule.
- Fix: split the clause. Eye-in-face uses each drawn point against the face width at that point's height. Brow-eye uses the drawn eye points including the flick.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 3)
