# PR #25 review (Opus, round 4) — clean-room check (ADR 0004 D2)

Target: feat/line-l1a @ f8cf129

## Conclusion
The clean-room check of ADR 0004 D2 (as amended by PR #27) passes for L1a: no line-art curve copies a trial curve, and no arc-drawn part's constants sit near a parameter set fitted in the trials. The trial-side details (which curves and sets were nearest, and their sources) are in the private refs repo's record under the same IDs. converged: yes.

## Previous round
Round 3 converged (Blocker 0 / Major 0); its minors are carried to L1b and L2 as planned. This round only adds the clean-room record.

## Clean-room check
Tools: refs repo @ `23696cb` (the shape check is unchanged since `c198265`). Date: 2026-12-02.

**Shape check** (`cleanroom_check.py`, line goldens a, b, m with `--origin`):
- 3 non-generic candidate curves (of 21 subpaths), 1,043 trial curves, 633 pairs compared, 0 failures.
- S1, the closest pair: discrete Fréchet distance 0.0256 (2.56% of the shape size). A pair fails only when 20% of its length matches within 2%.

**Parameter check** (`param_check.py`, per group, threshold 0.1, baseline = the coloured renderer on main):
- Self-test: copy, 5%-shift and one-group controls fail as required (124 trial sets); the baseline passes.

| ID | characters | group | distance to the nearest trial set |
| --- | --- | --- | --- |
| P1 | a, b | ear-outline | 0.549, 0.540 |
| P2 | m | ear-outline | 0.594 |
| P3 | a, b, m | ear-inner | 2.264 |
| P4 | a, b, m | body (neck) | 7.0–9.4 |
| P5 | a, b, m | hair-arc (temporary hair) | 3.9–4.7 |

- "No counterpart" constants: 0. Groups not checked: 0.
- Failures: 0. Waivers: none.

## Findings
### n1 (nit): PROVENANCE still says "clean-room check pending".
- Fix: write the date and the checks applied (ADR 0004 D5). Done in the same commit as this record.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 1, fixed)
