# ADR 0004 review (Opus, round 11) — PR #29 D2 "自前の値の規則"

Target: docs/adr-0004-origin-rule @ fc35468d78836094907f6c7579c824fb04de59f3

## Conclusion
The revision fixes the mechanics that round 10 objected to:
- Condition 1 requires every value of the group to equal the baseline: exactly for code constants, within one rounding step for values measured from SVG.
- Condition 2 ("試作に寄っていない") stops a verbatim copy of the nearest trial set from passing. I checked this by working through the numbers below.
- The baseline is pinned to a commit and stays pinned after the switch.
- Mixed groups, groups that the baseline does not have, and values taken from another expression all fall back to the 0.1 check.

One Major remains, in the new anchor. The text says commit `4ec8754` "was merged before the first trial file". The public dates do not fit that easily:
- `4ec8754` is the U3 hair commit, written on the first trial day.
- The public record already shows reference-image work on that day, before the merge.
- The evidence the text names (file times) cannot establish the order.

converged: no.

## Previous round
- M1 (0.01 tolerance passes copies of trial sets): **resolved**.
  - Condition 1 is now exact for code constants and one rounding step for SVG values.
  - Condition 2 makes a copy of a trial set fail even when it lies inside that tolerance. For example: the baseline is at distance 0.017 from a trial set, and a copy of that set is at distance 0, which is below 0.017 / 2.
  - The control now names the trial sets nearest the baseline. I checked the arithmetic against the 判定 bullet: the floor spread of 0.02 gives a per-value tolerance of 0.003, and that copy still fails condition 2.
- M2 (anchor not pinned; D4/D5 delete it): **resolved as to pinning**. The rule now uses `4ec8754` and says to keep using it after the switch and in L4. The claim that this commit predates the trials is a new problem (M1 below).
- m1 (contradiction with the 道具 bullet): **resolved**.
  - The 道具 bullet now evaluates the coloured control under the rule and records the result without it.
  - The rule bullet says that groups passed as 自前 have no positive control at 0.1, and that a failure is resolved by rewriting.
- m2 (undefined "same character / same expression"): **resolved**.
  - The six extras are identified by the name under which the coloured drawing drew them.
  - Partial groups, groups with no counterpart, and values from another expression go to 0.1.
  - The rule applies to all parts.
- m3 (PROVENANCE and records): **resolved**.
  - The D2 records bullet and the D5 PROVENANCE wording add `values reused from the coloured renderer at 4ec8754`.
  - The private record lists, for each 自前 group, the baseline value and the minimum distance.
- nit 1 (measuring from SVG not reflected in the "何の数値を" bullet): **resolved**. The sentence moved into that bullet and names `tools/param_eye_svg.py`.
- nit 2 (no review count on the status line): **not yet**. The line now says "PR #29。owner 決定". The review count is to be added after convergence (n1 below).

## Findings

### M1 (Major): The rule says the baseline `4ec8754` "was merged before the first trial file". The public history contradicts this, and the evidence the rule names cannot settle it.

- Evidence (public history; I did not read the private repo):
  - `git show -s 4ec8754` shows a squash of PR #15, "feat(hair): 髪のテンプレート (ADR 0001 U3)". It was committed 2026-11-24 05:26 +0900 (2026-11-23 20:26 UTC). The PR #15 branch commit `5d77920` is from 2026-11-23 11:55 UTC.
  - Between `a6b16db` (PR #12, U2, 2026-11-23 03:00 UTC) and `4ec8754`, the only `src/` changes are in hair: `src/hair*.ts`, the `HAIR_TEMPLATES` type in `params.ts`, `random.ts` and `validate.ts`. So in practice, the anchor for every non-hair part is `a6b16db`. The later commit matters only for hair.
  - The background of this ADR dates the trials "2026-11-23〜24". The repo works in +0900: the commit offsets and ADR dates are in that zone. So the trials began on 11-23 JST, and the merge is on 11-24 JST.
  - Public PROVENANCE dates reference work to 11-23: `ai-0001` and `ai-0002` were generated and accepted on 2026-11-23. Commit `3f0037f`, "derive repeatability face width from AI marks", is from 2026-11-23 12:45 UTC, before the merge.
  - The PROVENANCE row for the U3 hair (`long`, `wavy`, "swept mature short variant", Codex, 2026-11-23) is from that same day. On that day ADR 0002 Q2 also decided to rebuild hair "ChatGPT の生成画像を元にする形で". Hair is the part that ADR 0002 D6 item 4 treats as the sharpest problem.
  - The rule applies to "すべての部品の群", which includes the 房 (hair lock) groups. So the part with the weakest pre-trial claim is the one that the anchor `4ec8754` adds.
  - The proof the rule requires is "試作のファイルの日時と、部品のコードの最後の変更の commit". File modification times record the last write, not when a file was created, and copying resets them. So they can make a trial look later than it was, which is the unsafe direction. Someone with access to the private repo can check them, but the check does not prove the order.
- Fix:
  - Pin the baseline per part to the last commit that changed that part's code: `a6b16db` for eyes, brows, mouths, nose and presets, which is also what `4ec8754` contains for them.
  - Define the start of the trials as the earliest trial artifact of any kind: the first private-repo commit, a generation or API record, or a PROVENANCE `ai-*` date and time. Record it in UTC in the private record.
  - Allow 自前 only for parts whose baseline commit is strictly earlier than that instant. Otherwise, for example for the U3 hair if it does not qualify, say explicitly that those groups always go to 0.1.
  - Give times in this bullet with their time zone, and make the "2026-11-23〜24" in the background consistent with it.

### m1 (Minor): For the groups measured from SVG, condition 1 is likely to fail even for an honest reuse, because the two renderers build the opening differently.
- Evidence:
  - The coloured opening at `4ec8754` is a cubic with control points at `-b*1.2` and `-b*1.3` (upper) and `b*(0.85…)` and `b*(0.95…)` (lower), applied to `hMul` and `squint`.
  - The line opening follows the D2 verbal spec: a high upper arc, a shallow lower arc and a pointed outer corner. It is a different curve.
  - Equal preset constants (for example smile `hMul 0.72`, `squint 0.6`) therefore give different SVG-measured opening, iris and highlight ratios. Ratios of two rounded differences can also differ by about 2 × 0.1/36 ≈ 0.006, which is more than the 0.003 stated.
  - So the groups that motivated the rule are the ones least likely to qualify. This is safe-side over-rejection, so it is not a hole. In practice the result is the rewrite path, or reusing the coloured curve construction.
- Fix: State the per-group tolerance from the measurement's error propagation (about one step per rounded coordinate in the measured quantity). State that for SVG groups, 自前 in practice requires the coloured construction. Otherwise the group goes to 0.1.

### n1 (nit): The status line still has no review count for PR #29. Add the rounds after convergence, as the PR #27 entry does.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 1 / nit 1)
