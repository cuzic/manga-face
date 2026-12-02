# ADR 0004 review (Opus, round 5) — PR #27 D2 calibration

Target: docs/adr-0004-cleanroom-calibration @ a3ae749aa106b969a8eaa4fd93306cf48b87b7ae

## Conclusion
The amendment's diagnosis is right. Under similarity transforms, a 2% tolerance cannot tell low-information curves apart, so the check as first written failed our own colored goldens. The shipped-art rules (ADR 0001 D6, D2's words-only handoff) are not weakened. But the calibration takes out whole classes from both sides of the comparison: closed shapes cut at corners into one or two arcs each, open one- or two-arc strokes, and any matched segment that is itself one or two arcs. Those classes include the trial shapes that the background (item 4) names as reference-fitted: the eye opening, the eyelid strokes, the brows and single lock strokes. The ADR does not say this, the negative controls do not probe it, and the PROVENANCE wording still claims a clean-room check for those parts. converged: no.

## Previous round
Round 4 converged (0/0/0/0). This amendment reopens only D2's "照合の検査" bullets and the status line. The rest of ADR 0004 is unchanged.

## Findings

### M1 (Major): The "generic shape" exclusion removes the reference-fitted eye, brow and lock shapes from the check, so D2's stated purpose is not met for exactly the parts it was written for. The ADR describes the cost only as "about one third left".
- Evidence: Background 4: "目の形の数値は参考画像に合わせて決めた". D2 spec: "開口は、上の弧が高く下の弧が浅い、目尻側がやや尖る形". That is a closed shape cut by sharp corners into arcs, which calibration 2 excludes: "閉じた形で、鋭い角(30° 以上)で分けたどの区間もまっすぐかこれに当たるものは、比べない … 両方の側に同じく当てる". Eyelids, brows and a lock following the cheek are one or two smooth arcs ("J・S の字"), so they are excluded too. The justification "2% … それより細かい形の情報を持たない" and the analogy to circles and rectangles do not hold. A circle has no free shape parameters under similarity, but two arcs with a corner carry several (curvature ratio, aspect, corner angles). Those are exactly the "numbers fitted to references" that background 4 warns about, and copying them reproduces the shape. D5's PROVENANCE row will still say "clean-room check YYYY-MM-DD" for the eye and brow parts.
- Fix: Say plainly in D2 which parts the geometric check no longer covers. For the excluded classes, add a replacement check: compare whole-shape similarity-invariant parameters (for example, arc curvature ratios, aspect and corner angles of the eye opening, lid and brow) against the trial values at a tighter tolerance, or compare whole curves at a tolerance well below 2%. Record per-part counts of retained trial curves (eye, face, lock, accent; counts only) in the review records.

### M2 (Major): The rule that a matched segment which is "itself generic" is not counted can cancel the 20%-partial-match criterion, and no negative control tests a partial copy or a copy of an excluded shape.
- Evidence: "一致した区間(20% 以上の長さ)そのものがこれに当たるとき(直線 2 本の V の字など)も、失敗に数えない". Under the same 2%-of-shape-size tolerance, a 20% sub-segment of almost any smooth curve can be described by one quadratic Bézier. After this rule, a match fails only if the matched span has a sharp corner or three or more bends. The negative controls ("試作の線 12 本 × そのまま・回転と拡大・0.1 に丸め・描き直し") copy whole lines. It is not stated whether the 12 lines were taken from the 992 retained lines, which would make them pass the controls by construction. So the controls cannot show the cost of calibrations 1 and 2. A shipped lock that copies a smooth 30–50% stretch of a trial lock, or a shipped eye opening that copies a trial one, is not shown to fail. The fixes for rotation and normalization bugs also live only in the private tool's comments.
- Fix: Add negative controls that (a) copy a smooth 20–50% sub-segment of a retained trial lock into a different own curve, and (b) copy a trial eye opening, lid and brow whole. Require them to fail, or document each passing case as an accepted, named gap. State how the 12 control lines were sampled (from all distinct trial curves, not only retained ones). Define "形の大きさ" for the matched-segment test (whole shape or segment).

### m1 (Minor): The match criterion for the "own origin" exclusion is not specified, so a whole reference-specific trial curve can be dropped because a fraction of it matches some colored curve.
- Evidence: "公開の色付きの描画 … が描く曲線と一致する試作の曲線は、比べる対象から外す". This does not say whether "一致" is the 20%-partial rule (which would drop the whole trial curve) or a whole-curve match. The origin set covers the parameter space widely (all characters except a and b, plus 40 random people).
- Fix: Exclude a trial curve only when the whole curve (or nearly all of it, for example 90% or more of its length) matches an origin curve. Otherwise, exclude only the matched span.

### m2 (Minor): The positive control is circular. The generic rule was widened until a and b passed ("弧 1 つだけにすると … 陽性の対照が通らなかった"), so their passing at 2.6% (0.6 points above the threshold) is fitted, not held-out evidence. It also exercises only colored shapes, not the tapered-band centerline path that the line-art output will use.
- Evidence: D2 calibration 2 and 3, and the self-check results line.
- Fix: Keep a held-out positive control that was not used for tuning (for example, new random seeds outside the origin set), and report its nearest-match distance. Add a line-art positive control from L1's own output once it exists.

### m3 (Minor): The numbers cannot be checked as written, and the tool version is not pinned.
- Evidence: "約 3 分の 1(1,106 本。1 で外したあと 992 本)" gives no denominator, and by these counts 992 is less than one third. The PR body says "角や曲がりを多く持つ" and the ADR says "3 つ以上". D2 promises "誰でも同じ結果を再現できる", but the self-check results and bug fixes are recorded only in private tool comments, and "道具を変えるたびに確かめる" lets the tool change between reviews.
- Fix: Give the total of distinct trial curves and the count after each step. Require each review record to state the private tool's commit and the self-check results it used.

### n1 (nit): The status line reads as though the amendment were already approved ("PR #27 のレビューのあと owner が承認").
- Fix: Write "owner の承認待ち" until approval, or add the approval date in the merge commit.

### n2 (nit): The label 「現行 SVG」 in quotes refers to a section name inside the private trial log. It leaks nothing sensitive, but "比較に入れた公開の色付きの描画" says the same thing without referring to the private log's structure.

## Verdict
converged: no (Blocker 0 / Major 2 / Minor 3 / nit 2)
