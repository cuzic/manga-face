# PR #30 review (Opus, round 4) — clean-room check (ADR 0004 D2)

Target: feat/line-l1b @ b0e4cbf

## Conclusion
The clean-room check of ADR 0004 D2 (as amended by PRs #27 and #29) passes for L1b: no line-art curve copies a trial curve, and every arc-drawn eye group either sits at least 0.1 from every parameter set fitted in the trials or equals the pre-trial coloured renderer's value (the origin rule). The trial-side details are in the private refs repo's record under the same IDs. converged: yes.

## Previous round
Round 3 converged (Blocker 0 / Major 0); its m1 and n3 were fixed in c1155c8 and b0e4cbf (CI green). This round only adds the clean-room record.

## Clean-room check
Tools: refs repo @ `84ec8d6` (the shape check is unchanged since `c198265`). Origin baseline: the coloured renderer at `a6b16db`. Date: 2026-12-02.

**Shape check** (`cleanroom_check.py`, the 12 line goldens with `--origin`):
- 3 non-generic candidate curves (the face outlines; the eye curves are one- or two-arc shapes, covered by the parameter check), 1,043 trial curves, 633 pairs compared, 0 failures.
- S1, the closest pair: discrete Fréchet distance 0.0256.

**Parameter check** (`param_check.py`, per group, threshold 0.1; eye groups measured from the drawn SVG of a, b, m × 4 expressions):
- Self-test: copy, 5%-shift, one-group and labelled nearest-copy controls fail as required (476 trial sets); the baseline passes.

| ID | group | judged by | rows | smallest distance |
| --- | --- | --- | --- | --- |
| P1 | ear-outline | 0.1 | 3 | 0.540 |
| P2 | ear-inner | 0.1 | 3 | 2.264 |
| P3 | body (neck) | 0.1 | 3 | 7.002 |
| P4 | hair-arc (temporary hair) | 0.1 | 3 | 3.880 |
| P5 | eye-shape (opening) | origin | 14 | 0.017 |
| P6 | eye-shape (opening) | 0.1 | 1 | 0.122 |
| P7 | eye-iris | origin | 4 | 0.033 |
| P8 | eye-iris (incl. the lowered smile iris) | 0.1 | 5 | 0.153 |
| P9 | eye-hl (big highlight) | origin | 9 | 0.057 |
| P10 | eye-double (double lid) | 0.1 | 8 | 0.604 |
| P11 | eye-lower (lower lid) | 0.1 | 9 | 5.248 |
| P12 | eye-flick | 0.1 | 8 | 4.928 |

- Groups passed by the origin rule: 27 rows (P5, P7, P9). They have no positive control for the 0.1 threshold (ADR 0004 D2).
- "No counterpart" constants: 0. Groups not checked: 0.
- Failures: 0. Waivers: none. (On the round-1 head, one eye-flick row failed against a line the tool had misclassified; the tool was fixed, not the candidate.)

## Findings
### n1 (nit): PROVENANCE still says "clean-room check pending" for the line-art eyes.
- Fix: write the date, the checks, and the reused values (ADR 0004 D2 origin rule, D5). Done in the same commit as this record.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 1, fixed)
