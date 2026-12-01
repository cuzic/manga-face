# ADR 0004 review (Opus, round 9) — PR #27 D2 calibration

Target: docs/adr-0004-cleanroom-calibration @ 939262f817d87d7f2943b288d7fd7cfcc9d431fe

## Conclusion
All seven round-8 findings are addressed in the text:
- The parameter check now computes a distance for each group and fails if any one group is under 0.1. A control with exactly one group copied has been added.
- The records are split. The public review record carries only the tool commit, counts, distances, and pair numbers with their decision. Trial lines, trial value sets, file names and origin evidence go into the private reference repository under the same numbers.
- The waiver bullet points at that split.
- Converting the trial's quantities is now required.
- The owner's view of the trial line for a waiver is an explicit exception.
- The threshold rule has a floor and a stop-and-ask exit.

The parameter check, the waiver rule and the record split fit together and can be carried out. They agree with D5 (which stages run the check, and the `(shape|parameters)` note in PROVENANCE), with ADR 0001 D6, and with AGENTS.md (public `docs/reviews/`, private details kept out). The numbers still agree: 8,979 → 1,106 → 1,043, 12 × 4 = 48, 11 partial copies, seeds 1–40 and 41–80, 3 of 40, floors 0.02 and 2°, threshold 0.1. The one exception is the 0.05 floor and the strict "未満" comparison, which disagree at the boundary (m3). The diff contains no trial data, trial file names, machine paths or private details. The private tool names and the tool commit were already accepted in earlier rounds.

What remains is wording and bookkeeping. There is no hole that would let reference-fitted geometry ship undetected.

## Previous round
- M1 (whole-set RMS lets a part pass when only its distinctive constants are copied): **resolved.** I read the 判定 bullet. It now says "部品の定数を、関係する群に分ける(目なら、開き・上まぶた・下まぶた・二重・瞳・ハイライト…)" and "**どれか 1 群でも**…0.1 未満なら失敗". The 道具 bullet adds the control "1 群だけを写して他の群を離した写しが失敗". The round-8 example (the 4 upper-lid constants copied exactly) now fails, because that group's distance is 0. What the grouping still misses is m1 below.
- M2 (required records would publish trial data): **resolved.** I read the new "記録の置き場" bullet. The public record gets only "道具の版、比べた数、最も近い一致の距離、失敗の組の番号と判断". "試作の線・試作の数値の組・試作のファイル名・作り方の証拠" go to the reference repository under the same number. The waiver bullet now says to write the details in the private record and "公開のレビュー記録には組の番号と判断だけ". The old parameter-check sentence that put "最も近い組" into the review record is gone, and so is the run-rule sentence. I grepped every "レビュー記録" in the ADR. The only other one (line 53) records control results for the tool, which are counts.
- m1 ("対応なし" had no rule): **resolved in substance.** The text now says "Claude が試作の側から換算できる量に直して比べる。換算できない定数だけを「対応なし」とし、定数ごとに 1 行の理由を書く". Two smaller gaps are left (m2 below).
- m2 (owner's per-pair approval vs. viewing only line-art output): **resolved.** The text says "この承認のときに限り、owner は参考リポジトリで一致した試作の線を見てよい(線画の見た目を決める確認ではないので…例外とする)".
- m3 (threshold rule could have no solution): **resolved.** Trial sets equal to the colored drawing's constants are excluded. The text says "0.05…より下げない。下げられないときは止めて、owner に聞く". There is a boundary slip (m3 below).
- nit 1 (combining characters): **resolved.** The text says "内蔵の人物ごとに測り、1 人でも失敗なら失敗".
- nit 2 (floor for non-length fractions): **resolved.** The text says "比・割合が 0.02".

## Findings

### m1 (Minor): The grouping's remaining blind spot is not stated, and the parenthetical still reads as a robustness claim.
- Evidence: "(特徴のある群だけを写しても通らない。群の中は全体で見るので、1 つの値だけをずらしても通らない)".
- Within a group, a partial copy still passes. Take the upper-lid group as thickness inner, thickness outer, flick length and flick angle. Copy the two thickness ratios exactly and move the flick by 0.15 spread each. The distance is 0.15·√(2/4) ≈ 0.106, so it passes. This is the granularity the owner chose, and the 1-line-per-group rule keeps groups small, so it is not a Major.
- Round 8 asked the ADR to say what the grouping does not catch, and the ADR does not say it.
- Fix: Add one clause, for example "群の一部の値だけの写し(群の中の 1〜2 個の定数)は、群の距離では見つけられない。これは手順(実装者は試作を開かない)で守る". Optionally require at least 2 constants per group, so that "群の中は全体で見る" is always meaningful.

### m2 (Minor): "対応なし" still has two loose ends: where its reason goes, and what happens when a whole group has no counterpart.
- Evidence:
  - The text says "定数ごとに 1 行の理由を書く", but the "記録の置き場" bullet lists neither "対応なし" nor its reasons on either side. A reason such as "the trial stored the flick as an end point" describes how the trial was parameterised, which is a private detail.
  - The distance formula does not say whether "対応なし" constants are left out of the group's RMS. Nor does it say what is reported when every constant of a group is "対応なし". Round 8 m1 asked for that group to be reported as "not checked", and the text does not say so.
  - Without that, a group can drop silently out of the check. The PROVENANCE row would still say "clean-room check … (parameters)".
- Fix:
  - Put the per-constant reasons in the private record. The public record gets only the renderer-side constant names and a count.
  - State that "対応なし" constants are left out of the group's RMS.
  - State that a group with no counterpart is reported, in both records, as 照合していない (not checked), and that the PROVENANCE row then does not claim "parameters" for that part, or says which groups were unchecked.

### m3 (Minor): The threshold floor of 0.05 and the strict "未満" disagree at the boundary.
- Evidence: The judgement is "距離が 0.1 未満なら失敗". The floor is "5% の対照が失敗になる値(0.05)より下げない".
- A copy with every value shifted by 5% of the spread has a distance of exactly 0.05. If the threshold is lowered to 0.05, "0.05 未満" is false, so that control passes. The value the text says still makes the control fail does not.
- Fix: Say "0.05 より大きい値までしか下げない", or compare with "以下".

### nit 1: The PR body's summary of the controls is incomplete
The summary bullet for `param_check.py` reads "試作の組・少しずらした写しは失敗、色付きの描画は通る". It leaves out the one-group control, the exclusion of trial sets equal to the public drawing, and the 0.05 floor with its stop-and-ask exit. All of these are in the ADR and in the r8 rows of the table. Add them to the summary so the body matches the ADR.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 3 / nit 1)
