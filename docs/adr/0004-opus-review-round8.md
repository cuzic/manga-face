# ADR 0004 review (Opus, round 8) — PR #27 D2 calibration

Target: docs/adr-0004-cleanroom-calibration @ b0eb07320cc774b5895d604be2f2c2384336a8cc

## Conclusion
All six round-7 findings are addressed in the text:
- The parameter check now compares only the renderer's own constants. It expresses them as ratios to the inputs, measures them at the `CHARACTERS` inputs, and excludes the per-character ADR 0001 D2 values, with the reason stated.
- The compared set is every renderer constant of every arc part. That covers lid thickness and flick, the double lid, the iris and highlights, and the nose, mouth and blush lines.
- The spread has floors.
- `param_check.py` has negative controls and a clean baseline.
- An unknown line origin counts as fitted, and parameter failures cannot be waived.
- The PR body describes the current decision and has rows for rounds 6 and 7.

The numbers agree with each other. A copy with every value shifted by 5% of the spread has an RMS of 0.05, under the 0.1 threshold, so it fails as the control requires. The figures 8,979 → 1,106 → 1,043, 12 × 4 = 48, seeds 1–40 and 41–80, and 3 of 40 are unchanged. No trial data, trial file names or machine paths are in the diff.

Two holes remain:
- Widening the parameter set to "all renderer constants" turns the single whole-set RMS into the weak point. A part whose distinctive sub-feature (the upper lid's thickness and flick) is copied exactly still passes, as long as its other constants differ.
- The text tells Claude to write the trial lines, their working records and the closest fitted set into the review record. Under AGENTS.md that record is a file committed to this public repository.

converged: no.

## Previous round
- M1 (inputs mixed with renderer constants; measurement point unspecified): **resolved.** I read "何の数値を". It compares only 描画側の定数, as ratios to the inputs, measured at the `CHARACTERS` inputs. It states that the person's inputs are not compared, and why: they predate the trials and are fixed by D2.
- M2 (eye list missed lid thickness and flick, iris and highlights; mouth, nose and blush absent): **resolved.** The set is now "描画側の定数すべて". The text names まぶたの線の太さと跳ね, 下まぶたの長さ, 二重の線, 瞳とハイライト, and "眉・鼻・口・頬・耳・房も同じ". The weighting this creates is new finding M1.
- m1 (zero spread; 10% fallback fails at zero): **resolved.** "幅には下限を置く(長さの比は 0.02、角度は 2°。1 組しかないときは下限を使う)". A zero spread falls back to the floor, and a value of zero no longer matters.
- m2 (no controls for `param_check.py`): **resolved.** Before use, each trial set itself and a copy with every value shifted by 5% of the spread must fail, and the pre-trial colored drawing's constants must pass. A gap in the threshold-adjustment rule is m3.
- m3 (where a line's origin comes from; waiver scope): **resolved.** The origin is shown from the trial's working record. "示せない線は、参考画像に当てはめた線として扱う". "数値の照合の失敗は、免除しない".
- m4 (PR body stale): **resolved.** The summary describes the parameter check, the default rewrite and the waiver. The table has rows for r6 M1–n1 and r7 M1–m4.

## Findings

### M1 (Major): The whole-set RMS lets a part pass when only its distinctive constants are copied, and the larger set makes this easier.
- Evidence:
  - The judgement is "その 2 乗の平均の平方根を距離とし、試作のどれか 1 組との距離が 0.1 未満なら失敗。組全体で見るので、1 つの値だけをずらしても通らない".
  - The set is now "描画側の定数すべて" for the part. For the eye that means the opening arcs, the lid thickness and flick, the lower-lid length, the double lid, the iris layers and three highlights, so about 15–20 constants.
  - Background 2 attributes the owner-praised improvement mainly to "目尻で太く外へ伸びる上まぶた、細く途切れる下まぶた". Background 4 says "目の形の数値は参考画像に合わせて決めた".
- Take n constants in the set. Copy k of them exactly and let the other n − k differ by d spreads each. The RMS is then d·√((n−k)/n).
  - Example: an eye set of 16 constants. Copy the 4 upper-lid constants exactly (inner and outer thickness, flick length, flick angle). Let the other 12 differ by 0.15 spread. The distance is 0.15·√(12/16) ≈ 0.13, so the part passes.
  - So the most reference-derived numbers can be transcribed into the spec without the check firing, as long as unrelated constants (highlight placement, iris ring) are the implementer's own.
  - The sentence "1 つの値だけをずらしても通らない" covers the opposite case, a full copy with one value nudged. It reads as robustness, but it does not address a partial copy.
  - The controls test only full copies (the set itself, and every value shifted by 5%), so they cannot reveal this.
- The owner's direction leaves partial copies of arc parts to this process check, so this is the stated goal left unmet, not a preference.
- Fix:
  - Compute the distance per sub-feature group, not per part. For the eye the groups are opening, upper lid (thickness profile and flick), lower lid, double lid, iris, and highlights. Brows, locks and ears are each one group, or split them the same way. Each group needs at least 2 constants.
  - Fail if any group is under 0.1 from the same group of any trial set.
  - Add a control: a trial set with exactly one group copied and every other constant far away must fail.
  - Replace "組全体で見るので…" with a statement of what the grouping catches and what it does not, for example one isolated constant.

### M2 (Major): The required records would put trial data and trial working-record details in the public repository.
- Evidence:
  - The waiver says "Claude は組ごとに、2 つの線、試作の線の作り方、判断をレビュー記録に書く". "試作の線の作り方は、参考リポジトリにあるその試作の作業記録(作ったスクリプトと記録)で示す".
  - The parameter check says "結果(部品ごとの最も近い組と距離、「対応なし」の定数、道具の commit)をレビュー記録に書く".
  - The run rule says "失敗の組と判断の理由をレビュー記録に書く".
  - AGENTS.md and `review-pr` define the review record as `docs/reviews/prNN-roundK.md` committed to the PR branch, in a public repo. The PR body itself says "試作のデータとファイル名は、この公開リポジトリには書かない". Impact says "試作の作業記録と照合の道具は、非公開の参考リポジトリに置く(ADR 0003 D4 の扱い)".
- Read literally, a waiver puts a trial curve and the script or record that made it (a trial file name) into a public file. Every parameter run puts the closest fitted set into a public file. That set may be its values, which are reference-fitted numbers, or its trial identifier. Nothing has been published yet, which is why this is a Major and not a Blocker. Followed as written at the first failure, it would be a Blocker.
- Fix: Split the record in two.
  - The public review record carries only opaque pair IDs, distances, counts, "対応なし" constant names (renderer side only), the tool commit, and the decision with its reason in general terms.
  - The trial lines, the closest set's values or identity, and the origin evidence go into a record in the private reference repository, keyed by the same IDs.
  - State this split once in D2, and point the waiver bullet, the parameter-check bullet and the run bullet at it.

### m1 (Minor): "対応なし" has no rule, so a change of parameterisation can empty the comparison.
- Evidence: "試作に対応する数値がない定数は、「対応なし」と記録する". The implementer never sees the trial, so their constants will often be parameterised differently: for example, a flick given as length and angle where the trial stored an end point, or a thickness given as a ratio where the trial stored two widths. Nothing says Claude must convert a trial quantity that can be derived. Nothing bounds how much of a part may be "対応なし".
- Fix: State that a renderer constant has a counterpart whenever the trial's fitted values determine it through a change of units or parameterisation, and that Claude converts it. Use "対応なし" only when the trial has no quantity for that feature, and record a one-line reason. With M1's groups, a group whose constants are all "対応なし" is reported as not checked.

### m2 (Minor): The owner's per-pair approval conflicts with the rule that the owner sees only line-art output.
- Evidence: D2 says "owner の確認は、線画の出力だけを見る(…参考画像や試作を横に並べない、重ねない)". The waiver requires "owner がその PR で組ごとに承認" of a match between an output line and a trial line.
- An owner who approves a pair has to look at the trial line, or approves blind. The waiver applies only to non-fitted lines, so viewing them does not carry reference influence. Still, the two rules contradict each other as written.
- Fix: Add a carve-out. For a waiver, the owner may view the matched non-fitted trial line in the private repository (M2). This view is a provenance decision, not a look review, and it gives no shape feedback.

### m3 (Minor): The threshold-adjustment rule can have no solution.
- Evidence: "通らなければ閾値を下げ、その値を ADR に書き直す". The negative control requires a 5%-shifted copy (RMS 0.05) to fail. If the pre-trial colored drawing's constants come within 0.05 of a trial set, no threshold meets both conditions. That can happen if a trial set reused the public drawing's constants, as calibration 1 found for curves. The rule does not say what to do then.
- Fix:
  - Exclude trial sets equal to the public drawing's constants, mirroring `--origin`.
  - Alternatively, state that when no threshold separates the controls, Claude stops and asks the owner. The threshold must not be lowered below the 5% control.

### nit 1: Measuring at "内蔵の人物(`CHARACTERS`)の入力" names several characters but no rule for combining them. Say "each character; record the closest; fail if any fails". A ratio can vary by character when the renderer clamps.

### nit 2: The floor "長さの比は 0.02" also has to cover dimensionless fractions that are not lengths, such as the drawn fraction of the lower lid and the iris aspect. Say "比・割合は 0.02".

## Verdict
converged: no (Blocker 0 / Major 2 / Minor 3 / nit 2)
