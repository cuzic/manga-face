# ADR 0004 review (Opus, round 7) — PR #27 D2 calibration

Target: docs/adr-0004-cleanroom-calibration @ 3c8054914a8be05292a8e821cc512fba809f66e8

## Conclusion
Round 6's two Majors are addressed in substance:
- The spec-number comparison is now a "数値の照合". It runs on code values at each stage's PR head, including L1a and PRs that change values after owner feedback. It has per-part quantity lists, a normalisation, an RMS distance over the whole set with a threshold, and a named tool. It also records the closest set and the tool commit.
- Triage now defaults to a rewrite. A flag may be waived only when the matched trial line was not fitted to a reference image, and only with the owner's approval of each pair in the PR. A match with a fitted line is always rewritten.

D5's PROVENANCE wording, the method bullet, the size definition, the tool commit and the citation are fixed. The figures agree with each other: 8,979 → 1,106 → 1,043, 12 × 4 = 48, seeds 1–40 for exclusion, 41–80 held out, 3 of 40 flagged. No trial data, trial file names or machine paths are in the diff. The private tool names and commit hash leak nothing.

The new parameter check is not yet one that can be carried out the same way twice. It mixes per-character inputs, which ADR 0004 D2 itself fixes to ADR 0001 D2 parameters, with the renderer's own shape constants, and it does not say which character or grid point is measured. Its eye list also leaves out the upper lid's thickness and flick, which background 2 names as the trial's most distinctive feature, even though (a) names まぶた as out of scope for the shape check. converged: no.

## Previous round
- M1 (spec-number comparison checks the spec; pass rule undefined): **resolved in structure.** I read the new "いつ・何に / 何の数値を / 何と / 判定 / 道具" bullets. Timing, inputs, normalisation, the whole-set distance and the record are all now stated. The remaining holes are new findings M1, M2, m1 and m2.
- M2 (triage has no decision rule): **resolved.** "失敗が出たときの扱い" makes rewriting the default. A waiver needs a non-fitted trial line plus the owner's approval of each pair. A fitted-line match is always rewritten, and each pair is recorded. This is sound. A gap in how a line's origin is established is m3.
- m1 (D5 wording): **resolved.** The row now ends with "clean-room check YYYY-MM-DD (shape|parameters)", and D5 says which check applied.
- m2 (method reads as catching partial copies; "形の大きさ" undefined): **resolved.** The method says the alignment is over the whole curve and points to "見るもの・見ないもの". The size is defined as twice the largest distance from the centroid.
- m3 (figures not reproducible; controls not re-run on tool change): **resolved.** The tool commit `c198265` and the total of 8,979 distinct trial curves are given. Any change to the tool requires re-running the negative control, the shape positives, the colored goldens and seeds 41–80, and recording the results.
- m4 (L1a arc parts before "L1b 以降"): **resolved.** The check now applies "L1a を含む各段", and ears are in the list.
- n1 (citation): **resolved.** It now cites "D2 の上の「実装者に渡さないもの」".

## Findings

### M1 (Major): The parameter check mixes per-character inputs with renderer constants, and does not say which character or grid point is measured. As written it either cannot fail or cannot be fixed.
- Evidence:
  - List: "目: 幅・高さ・上下のまぶたの弧のふくらみ・目尻と目頭の高さの差・傾き。眉: … 傾き・目からの高さ。房: 長さ・幅・…". The check runs on "その PR の head の**コードにある値**".
  - D2 "人物の差": "目の位置・幅・高さ・傾き、虹彩の大きさ、あごの形は、ADR 0001 D2 のパラメータのまま". Hair lock length and width are driven by the D3 inputs (`length`, `volume`, `strands`, `tipCurl`).
- Width, height and tilt are not values in the code. They are inputs, ranged by ADR 0001 D2 (public and earlier than the trials) and chosen per character. The rule does not say which inputs to evaluate:
  - At the goldens' characters, the result depends on which characters happen to be in the goldens.
  - Over the `head` × `eyes` grid that L1 already runs, or the hair grid in L2, some grid point is very likely to fall within 0.1 of one of the fitted sets, because the fitted values lie inside the public ranges. The check then fails, and "その部品の形を言葉の幾何から決め直す" cannot fix it, because D2 fixes those quantities to ADR 0001 D2 parameters.
  - Either way, the half of each set that is input-driven adds noise or unavoidable failures, not evidence of copying.
- Fix:
  - Split each part's set into two kinds. Renderer constants are the quantities the line code itself decides, expressed as ratios to the inputs: lid sag ratios, the inner/outer corner offset as a fraction of the eye height, lock taper and bend position as fractions of the length, and so on. Per-character inputs are the ADR 0001 D2 and D3 values.
  - Compare only the renderer constants. Evaluate them at a stated set of inputs: each fitted trial set's own input values, or, failing that, the defaults.
  - State that per-character inputs are excluded, and why: their ranges are public and predate the trials, and any user may choose any in-range value.

### M2 (Major): The eye list leaves out the upper lid's thickness and flick, the iris and the highlights. These are the trial's distinctive features, and (a) puts まぶた outside the shape check.
- Evidence:
  - (a) says "目の開き・まぶた・眉・髪の 1 本の房など、弧 1〜2 つで描ける部品" are not shape-checked.
  - The eye list covers only the opening and the arc sags: "幅・高さ・上下のまぶたの弧のふくらみ・目尻と目頭の高さの差・傾き".
  - Background 2 credits the improvement the owner praised to "目尻で太く外へ伸びる上まぶた、細く途切れる下まぶた、縦長の虹彩と大小のハイライト", and background 4 says "目の形の数値は参考画像に合わせて決めた".
  - Round 6 asked for "the lid's thickness ratio and flick length and angle".
- As written, the most reference-derived eye numbers are guarded by neither check. Those numbers are the upper lid's thickness profile, the flick length and angle, the fraction of the lower lid that is drawn, the double-lid offset, the iris aspect and the highlight positions and sizes. The list also ends in "など" for (a) but is closed for the parameter check. Mouth, nose and blush lines are one-arc parts that appear in neither list, with no stated reason.
- Fix:
  - Add a lid set (inner/outer thickness ratio, flick length and angle, lower-lid drawn fraction, double-lid offset) and an iris set (aspect, ring and pupil ratios, highlight centres and radii as fractions of the iris).
  - Either list the parameters for every part (a) covers, or state that the remaining arc parts (mouth, nose, blush) are exempt, and why. For example, their shapes come from ADR 0001 D3 expression parameters and were not fitted in the trials.

### m1 (Minor): The normalisation is undefined when the spread is zero, and its fallback fails for values near zero.
- Evidence: "試作の組どうしの値の幅(1 組しかないときはその値の 10%)で差を割り". The ADR says 24 of the trial people share one face drawing, so a quantity can have a spread of exactly 0 across many sets: a division by zero. The fallback "その値の 10%" is 0 when the value is 0 (a tilt or corner difference of 0°, which is common), the same problem round 6 raised for relative 2%. A tool that returns an infinite distance silently drops the quantity. One that returns 0 always fails.
- Fix: Use as the scale the larger of the spread and an absolute floor for each quantity, for example 0.01 head radius for lengths and 1° for angles. State the floor in D2.

### m2 (Minor): `param_check.py` has no controls, so the 0.1 threshold is uncalibrated.
- Evidence: The shape tool must show negative controls before use ("負の対照 … を確かめてから使う") and re-run them when it changes. The parameter tool only has to be "作る" before the L1a record, and 0.1 is given without any measurement.
- Fix: Before the L1a record, require these negative controls: every trial set itself, and a copy with every value moved by about 0.05 of the scale, must fail. Require this clean baseline: values measured from the pre-trial colored drawing for the same parts must pass. Record the result in the tool's comment, and re-run it when the tool changes, as for the shape tool.

### m3 (Minor): The waiver depends on each trial line's origin, but no rule says where that origin comes from or what to do when it is unknown.
- Evidence: "一致した試作の線が**参考画像に当てはめていない線**(手続きで作った線、公開の描画の写し)… のときだけ". The trial work log is private and mixed. Calibration 1 had to discover the copies of the public drawing by matching them.
- Fix: State that a line's origin must be shown from the trial record (the procedure or the code that made it). A line whose origin cannot be shown counts as fitted, so it must be rewritten. Also state that parameter-check failures cannot be waived, because the trial sets they compare against are fitted by definition. As written, the waiver bullet is general and could be read as covering them.

### m4 (Minor): The PR body describes the round-5 text, not the decision under approval.
- Evidence: The PR body says "見ないもの … は、仕様のレビューで数値を試作の当てはめた値と並べて記録し、近ければ書き直す" and "照合の失敗は組ごとに人が判断し、理由をレビュー記録に書く". The ADR now checks code values at each PR and defaults to a rewrite with an owner-approved waiver. The fix table has no rows for round 6. The owner approves from this PR (AGENTS.md: PR body states what and why, plus the finding → fix table).
- Fix: Update the summary and add the round-6 (and round-7) rows to the finding → fix table.

## Verdict
converged: no (Blocker 0 / Major 2 / Minor 4 / nit 0)
