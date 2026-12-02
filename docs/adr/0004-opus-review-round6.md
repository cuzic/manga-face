# ADR 0004 review (Opus, round 6) — PR #27 D2 calibration

Target: docs/adr-0004-cleanroom-calibration @ 5d8a90b686f010bfdc02c83c191645c116135be6

## Conclusion
The amendment now states its coverage honestly. A new bullet, "照合が見るもの・見ないもの", says the shape check finds whole copies of shape-rich curves only. It names what the check does not see: arc-only parts, partial copies and spliced copies. The partial-copy control is reported as a miss, not hidden. The tool's private-repo commit must be recorded in every review record. The 80% rule for own shapes fixes round 5 m1. The held-out seeds 41–80 give a real positive control, and their flags are reported. Per the owner's decision, this round does not reopen whether out-of-scope parts should be shape-checked.

Two holes remain in the process that is meant to cover what the shape check does not see:
- The spec-number comparison checks the spec, not the shipped part, and its pass rule is not defined well enough to carry out the same way twice.
- The triage of flags has no rule for deciding what counts as a coincidence. The coincidence argument the ADR itself uses (the drawing predates the trials) can never apply to line-art output, so as written any flag can be waived, and the check can never fail a PR.

The phrase 「試作の手続きで作った巻き毛の線」 describes a class of trial lines. It does not name a file, path or data item, so it is acceptable in the public repo. No trial data, file names or machine paths appear in the diff. converged: no.

## Previous round
- M1 (arc parts excluded without saying so): **resolved as directed.** D2 now lists (a) arc-only parts as outside the shape check and adds the spec-number comparison. I checked the new "見ない (a)" and "手順で守る" bullets. The remaining gaps in that process are new finding M1 below. D5's PROVENANCE wording is carried as m1.
- M2 (partial copies, sampling of the controls): **resolved as directed.** The partial-copy control (40–70%, 11 of 11 missed) is recorded, and partial and spliced copies are listed as (b) and (c). How the 12 controls were sampled is stated only in the PR body and the private tool ("ファイルごとの最長"), not in the ADR. "形の大きさ" is still not defined (see m2).
- m1 (match rule for own shapes): **resolved.** Calibration 1 now excludes a trial curve only when it matches over at least 80% of its length.
- m2 (circular positive control): **resolved.** Seeds 41–80 are held out, and their result (3 of 40 flagged) is recorded. Calibration 3 notes that a and b were used for tuning. The line-art positive control is left to the PR #25 record. That is acceptable, because the strict-criterion trial already includes the L1a golden.
- m3 (numbers, tool version): **mostly resolved.** "約 3 分の 1" is gone, and the tool commit is required in every review record. The total number of distinct trial curves is still not given, and the self-check figures written into the ADR are not tied to a tool commit (see m3).
- n1 (status line): **resolved.** The line now says the amendment is under review and merges after owner approval.
- n2 (「現行 SVG」): **resolved.** I grepped the diff, and the label is gone.

## Findings

### M1 (Major): The spec-number comparison, the only guard for arc parts (a), checks the spec rather than the shipped part, and its pass rule is undefined.
- Evidence: "L1b 以降の仕様のレビューで、Claude が (a) の部品の数値を試作の当てはめた値と並べてレビュー記録に書き、同じ部品の数値の組が試作の 1 つの組に近い(どの値も 2% 以内)ときは、仕様を書き直す。"
  - **Timing.** The comparison runs only at spec review. After that, the numbers that ship change in two ways that D2 itself allows: the implementer turns words into constants, and owner feedback is passed on as words ("目尻の跳ねを短く"). The owner has seen the trials and liked them (background 1 and 2), so tuning by taste can move the shipped values back toward the trial values. Nothing compares the shipped values.
  - **Pass rule.** It is not defined which quantities make up "数値の組" for each part, how they are normalised (relative 2% means nothing for a tilt near 0 or an angle), or which trial sets are compared. The phrase "試作の 1 つの組" suggests the many fitted sets (4 fitted people, 24 people, 6 variants per part).
  - **Evasion.** "どの値も 2% 以内" is conjunctive. Moving one value of an otherwise identical set by 2.1% passes.
- Fix:
  - Run the comparison again at each L1b–L4 PR review and at the switch PR, on values measured from the code at the reviewed head, in the same review record as the shape check.
  - List the quantities for each part type, each normalised to the part's size: for example, the eye opening's aspect, the upper/lower arc sag ratio and the corner angles; the lid's thickness ratio and flick length and angle; the brow's sag, length ratio and tilt.
  - Give an absolute tolerance for each quantity, and trigger on a distance over the whole set (for example, the largest normalised deviation, or the number of values within tolerance), so that one changed value does not clear it.
  - Record how many trial sets were compared and the closest distance.

### M2 (Major): Triage of flags has no decision rule, so any flag can be waived, and the check can never fail a PR.
- Evidence: "照合が失敗を出したときは、Claude が組ごとに 2 つの線と出どころを見て、写しなら直させ、偶然なら理由をレビュー記録に書く。owner はその記録を見て判断できる。"
  - The only coincidence argument the ADR gives is temporal: "公開の描画は試作より前に書いたので、これは偶然の一致". That argument is never available for line-art output, which is written after the trials, from specs written by the same person who made the trials.
  - The clean false-positive rate on hair is already 3 of 40 people, matching over 68–75% of the length. L2 runs the full grid of hair parameters (D2 method), so there may be many flags, and each will be closed by "a reason" with no stated test.
  - The owner "can judge" from the record, but no approval of a waiver is required.
- Fix: Define in D2 when a flag may be recorded as a coincidence. For example, all of the following must hold:
  1. The match is within the clean baseline measured on the pre-trial colored drawings (match length and distance no worse than the worst clean flag, currently 75% of length).
  2. The trial curve was made by procedure, not fitted to a reference.
  3. The shipped curve's parameters trace to spec values written down before the run.

  Any other flag means the part is rewritten, not waived. Require the owner's approval of each waiver in the PR, and report flags as counts by part and by origin of the trial curve (fitted or procedural).

### m1 (Minor): D5's PROVENANCE wording still claims a "clean-room check" date for parts the shape check does not cover.
- Evidence: D5: "clean-room check YYYY-MM-DD とし、照合の日を書く". For eyes, lids, brows and single locks, the check that actually applies is the spec-number comparison (M1). The row will show a shape-match date for a part the shape check excluded.
- Fix: Change the D5 wording to name the check that applied, for example "clean-room check YYYY-MM-DD (shape match)" or "(spec-value comparison; arc-only part, ADR 0004 D2)".

### m2 (Minor): The method bullet still reads as if it detects partial copies, and "形の大きさ" is undefined.
- Evidence: The method says "どちらかの線の 20% 以上の長さの区間が … 一致したら失敗". The new bullet says the tool aligns whole curves, so 40–70% partial copies are all missed. A reader of the method alone would think a 20% partial copy is caught.
- Fix: In the method bullet, state that the alignment is fitted over the whole curve, so the 20% span rule finds near-whole copies only, and point to "見ないもの (b)". Define "形の大きさ" (for example, the diagonal of the whole curve's bounding box).

### m3 (Minor): The self-check figures in the ADR are not reproducible as written, and re-running the controls is not required when the tool changes.
- Evidence: The counts 1,106 and 1,043, the 48 negatives, the 11 partial misses and 3 of 40 are given as "改訂の時点の自己検査" with no tool commit. The total number of distinct trial curves before calibration 2 is still missing. Commits of the tool are required only in later review records, and no rule says that the negative and positive controls are re-run and their results recorded when the tool changes between reviews.
- Fix: Add the tool commit for the amendment's figures (a private commit hash leaks nothing) and the total of distinct trial curves. Require each review record to state that the negative and positive controls passed at the recorded commit.

### m4 (Minor): Arc parts in L1a fall before "L1b 以降" without a stated reason.
- Evidence: PR #25 (L1a) ships the ear ellipse, the ear's inner line and the temporary head arc. These are one- or two-arc parts (class (a)), but the number comparison starts at L1b.
- Fix: State that L1a's arc parts are exempt and why (they come from ADR 0001 D2 parameters or were chosen in review with no trial values), or include them in the comparison when PR #25 is recorded.

### n1 (nit): The rule that the implementer does not open the trials is cited as "(D5)", but it lives in D2 ("実装者に渡さないもの").
- Fix: Cite D2.

## Verdict
converged: no (Blocker 0 / Major 2 / Minor 4 / nit 1)
