# PR #32 review (Opus, round 5) — clean-room check (ADR 0004 D2)

Target: feat/line-l1c @ 8ab760b (this record is added on top)

## Conclusion
The clean-room check of ADR 0004 D2 passes for L1c: no line-art curve copies a trial curve, and every arc-drawn group either sits at least 0.1 from every parameter set fitted in the trials or equals the pre-trial coloured renderer's value (the origin rule). The first L1c brows failed the parameter check and were returned to the coloured renderer's brow (ADR 0004 D2: "基準の描画の値に戻す"). The trial-side details are in the private refs repo's record under the same IDs. converged: yes.

## Previous round
Round 4 converged (Blocker 0 / Major 0); its m1 and n1 were fixed in 8ab760b (comments only). This round only adds the clean-room record.

## Clean-room check
Tools: refs repo @ `18c7eca`. Origin baseline: the coloured renderer at `a6b16db`. Date: 2026-12-07.

**Shape check** (`cleanroom_check.py`, the 12 line goldens with `--origin`):
- Tool change in this round: a path that is exactly one ellipse drawn as arcs is skipped like an `<ellipse>` element (both are generic primitives). It removed a match between the surprise "o" mouth (an exact ellipse) and part of rounded trial outlines. After the change the self-test, the coloured goldens and the held-out seeds 41–80 give the same results as before (held-out: the 3 documented false positives).
- 6 non-generic candidate curves, 1,043 trial curves, 771 pairs compared, 0 failures.
- S1, the closest pair: discrete Fréchet distance 0.0256.

**Parameter check** (`param_check.py`, per group, threshold 0.1; eye groups and the new brow, nose, mouth and blush groups measured from the drawn SVG of a, b, m × 4 expressions):
- Self-test: copy, 5%-shift, one-group and labelled nearest-copy controls fail as required (865 trial sets); the baseline passes.

| ID | group | judged by | rows | smallest distance |
| --- | --- | --- | --- | --- |
| P1 | ear-outline | 0.1 | 3 | 0.540 |
| P2 | ear-inner | 0.1 | 3 | 2.264 |
| P3 | body (neck) | 0.1 | 3 | 7.002 |
| P4 | hair-arc (temporary hair) | 0.1 | 3 | 3.880 |
| P5 | eye-shape | origin | 14 | 0.017 |
| P6 | eye-shape | 0.1 | 1 | 0.122 |
| P7 | eye-iris | origin | 4 | 0.033 |
| P8 | eye-iris | 0.1 | 5 | 0.153 |
| P9 | eye-hl | origin | 9 | 0.057 |
| P10 | eye-double | 0.1 | 8 | 0.604 |
| P11 | eye-lower | 0.1 | 9 | 5.248 |
| P12 | eye-flick | 0.1 | 8 | 4.928 |
| P13 | brow-place | origin | 12 | 0.004 |
| P14 | brow-shape | origin | 1 | 0.060 |
| P15 | brow-shape | 0.1 | 11 | 0.218 |
| P16 | nose | 0.1 | 12 | 0.276 |
| P17 | mouth-line | 0.1 | 6 | 0.233 |
| P18 | mouth-shape | 0.1 | 6 | 0.786 |
| P19 | blush | not checked | 12 | – |

- Groups passed by the origin rule: 40 rows (P5, P7, P9, P13, P14). They have no positive control for the 0.1 threshold (ADR 0004 D2).
- Groups not checked: 1 (P19, blush: the trials have no set for it). "No counterpart" constants: 0.
- Failures: 0. Waivers: none. (Before 63312cd, the brows drawn as a taper failed brow-place and brow-shape at 0.016–0.097; they were returned to the coloured brow. A tool bug that read the line-art double lid as a brow was fixed, not the candidate.)

## Findings
None.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 0)
