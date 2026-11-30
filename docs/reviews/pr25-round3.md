# PR #25 review (Opus, round 3)

Target: feat/line-l1a @ f12fe04ab3a83b24728f3a5b0618a0cb03146aac (reviewed range 98f7a96..f12fe04ab3a83b24728f3a5b0618a0cb03146aac)

## Conclusion
Both round-2 findings that this PR had to fix (M1, m1) are fixed as the round-2 spec asked. m2 is deferred to L2 as the spec says, and the PR body's table records that. The ear is now `rx 11, ry 16`, and the inner arc runs at 5.6 out from the ear centre with a 0.8 bulge and `max 3.0`. In a 10x Chromium crop of a and m, the inner line is a separate stroke, with paper on both sides. The new clearance test fails under each of the round-2 mutations. The four DoD commands (108/108 tests), all 17 `measure --check` rows and CI on f12fe04 pass. The first `measure (chromium)` run failed in the post-measure step `render before and after brow crops` with `Page.captureScreenshot: Unable to capture screenshot`. The `measure --check` step before it had passed. The same step passes locally on this head, and a rerun of the failed job passed. This is a flaky Chromium screenshot in existing tooling, not caused by this PR. The coloured goldens and the files at the `src/` root are untouched (the diff against the merge base touches only `src/line/`, `goldens/line/`, `test/`, `tools/`, `docs/reviews/` and `PROVENANCE.md`). Line-art determinism (Node twice and Node/Chromium) and purity pass. One Minor remains. It is a gap in the new width measurement, and the shipped output is not affected. No other PRs are open. converged: yes.

## Previous round
- M1 (inner line merges with the ear outline): resolved as specified. I checked beyond the spec's 7 inputs. I swept the full head grid: `cheek` 74–96 step 2, `chin` 90–98, `jaw` 0–1 step 0.05 and `chinW` 0–16 step 2, which is 20,412 normalised heads. I measured every taper vertex against a 200-segment face outline and a 720-point ellipse. The worst clearance beyond the face stroke's outer edge is 2.68. The worst clearance inside the ear stroke's inner edge is 0.99, at `cheek` 74. Both are above 0.8. The left and right tapers mirror each other exactly about x = 150 for `cheek` 74/76/85/96, and `mirror: true` only wraps the fragment. Mutations: moving the arc to `ex + s*9 … +13` fails the clearance test, and so does putting the ellipse back to `rx 9, ry 15`. In each case the golden test is the only other failure.
- m1 (widths are pair distances, so a collapsed shape reports full width): resolved as specified. With the tangent mutation (offset along the tangent, so the shape has zero area), the straight, arc and zero-ramp `widths` tests fail, and so does the ear-taper minimum test. The shipped ear tapers now report a minimum of 2.9 (`max` 3.0). The 0.1 shortfall comes from interpolating into the ramp at t = 0.2, and it errs on the safe side. Gap remaining on sharp turns: see m1.
- m2 (`lineValidate` → `lineTopViolations` untested): deferred to L2 by the round-2 spec, and the deferral is recorded in the PR body. Not re-raised.

## Findings
### m1 (Minor): on a sharp corner, the projected width still reports the full width while the drawn shape is pinched below 2.8 (ADR 0004 D6 「すべての点で幅 2.8 単位以上」)
- Evidence: the offsets use the neighbour-chord normal, which at a corner is the bisector, and there is no miter compensation. The drawn stroke is therefore thinner at a corner by about cos(turn/2). The measurement projects onto that same bisector normal, so it does not see the pinch. With `{max: 3, tip: 1, rampIn: 0.2, rampOut: 0.2}`, I compared the reported minimum with the true thickness, taken as the shortest distance from each middle vertex on one side to the other side's polyline:

  | centreline | reported min | true min |
  | --- | --- | --- |
  | straight | 2.9 | 2.99 |
  | 90° V (`M0 0 L24 24 L48 0`) | 2.8 | 2.37 |
  | 60° V | 2.7 | 1.90 |
  | 30° V | 2.6 | 1.26 |
  | U-turn (`M0 0 L50 0 L0 1`) | 2.3 | 0.10 |
  | smooth hairpin (`Q 40 10 0 20`) | 2.9 | 2.80 |

  Sharp V shapes and U-turns are now flagged, which is what round-2 m1 asked for. A right-angle corner still passes the D6 row with a drawn width of 2.37. The L1a ear arc is smooth (true minimum about 2.8, matching the hairpin row), so no shipped output is affected.
- Fix (defer to L1b, where eyelids and brows may have corners): in the L1b spec, either forbid corners in taper centrelines (validate the turn angle between neighbouring resampled segments) or measure the drawn thickness directly, as the shortest distance from each side to the other side's polyline. Add a test in which the 90° V must fail.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 0)
