# ADR 0004 review (Opus, round 10) — PR #29 D2 "自前の値の規則"

Target: docs/adr-0004-origin-rule @ 78104b2bd2e7a3928712aa1ad39baf5b591e74ea

## Conclusion
The new rule addresses a real problem. The coloured eye, written before the trials, falls within 0.017–0.083 of some trial eye sets, so the threshold rule cannot be met. The owner's direction is also sound: values that come from the public, pre-trial code should pass because of where they came from, not because they are waived.

As written, though, the rule has two holes that defeat the clean-room purpose of D2:
- The tolerance of 0.01 per value is much wider than the radius the check fails at. Inside that tolerance, a verbatim copy of a reference-fitted trial set can be shipped as "自前".
- The anchor, "the coloured drawing", is not pinned to a commit. D4/D5 overwrite and then delete the coloured drawing. At the switch PR and in L4, where D5 still requires the check, the rule becomes self-referential, so every value passes.

The rule also contradicts the 道具 bullet's control, which says the coloured drawing passes, and it leaves "same character, same expression" undefined for expressions that the coloured renderer draws differently. converged: no.

## Previous round
Round 9 converged (Blocker 0 / Major 0). Its Minors were addressed in PR #27 before merge; this round reviews only the bullet that PR #29 adds and the status line.

## Findings

### M1 (Major): The 0.01-per-value tolerance passes verbatim copies of trial sets that lie near the coloured values, so the rule can ship values that were not written before the trials.

Evidence (the 判定 bullet and the new bullet, docs/adr/0004-line-art-renderer.md:60 and :62):

- The scales do not match:
  - The ordinary check fails a group when its RMS of (difference / spread) is under 0.1.
  - At the floor spread of 0.02, the fail radius per value is therefore 0.1 × 0.02 = 0.002.
  - The 自前 window is "数値ごとに 0.01 以内". That is ±0.5 spread units, five times the fail radius, applied to every value.
- The bullet's own premise shows that trial sets sit inside this window:
  - The coloured eye is at group distance 0.017 from some trial sets.
  - So every value of those sets differs from the coloured value by about 0.017 spread units or less, which is far below 0.01 absolute for any spread under about 0.5.
  - An implementer or spec writer can copy such a trial set exactly: distance 0 to a reference-fitted set, which the normal check fails.
  - "等しい(0.01 以内)" then labels it "自前".
- More generally, any value within ±0.01 of the coloured value can be moved onto the nearest trial value inside that band, and it still passes.
- The stated control ("試作の組を、色付きの人物・表情の名前を付けて写したものが失敗になること") cannot fail for exactly those near sets. The ADR text therefore implies a passing control. The PR body reports "27 がすべて失敗". So either the tool uses a narrower equality than the ADR, or the 27 controls did not include the trial sets nearest the coloured eye. A reviewer cannot tell which from the public text.
- The justification "座標を 0.1 に丸めるため" fits values measured from SVG. It does not fit code constants, which the "何の数値を" bullet says are compared as they stand in the code and can be compared exactly.
- "0.01" also has no unit for angles. 0.01° is below the rounding noise of a short line, and 0.01 of anything else is not defined.

Fix:
- For code constants, require that the line constant is the coloured constant: the same literal, or imported from it, and compared exactly.
- For groups measured from SVG, derive the tolerance per value from the rounding (0.1 / the denominator, and an angle bound from the segment length).
- Also require that the candidate group is no closer to any trial set than the coloured group is, within that rounding.
- Make the control include the trial sets nearest the coloured values.

### M2 (Major): The anchor of the rule, "the coloured drawing", is not pinned, and D4/D5 replace and delete it while the check must keep running.

Evidence:
- D4 says that at the switch the line overrides are merged into the public `PRESETS` and that the coloured drawing is deleted. D1 and D5 add "色付きの描画と検査を消す".
- D5 requires the clean-room check in the switch PR and in L4.
- At those heads, "同じ人物・同じ表情の色付きの描画の値" either does not exist or is the line art itself. Read the second way, every group equals "the coloured value" and passes as 自前.
- Before the switch, nothing pins which coloured code counts. The text says only "試作より前に書いた公開のコード".
- The public history does not show that ordering: `src/eyes.ts`, `presets.ts`, `brows.ts` and `mouths.ts` were committed on 2026-11-23, the first day of the trials ("2026-11-23〜24" in 背景). `hair.ts` and `params.ts` changed on 11-24 and 11-25.
- The shape check's `--origin` relies on the same claim, but it only removes trial curves from the comparison. This rule passes values that ship, so its anchor carries more weight.

Fix:
- Name one fixed commit of the coloured renderer as the baseline for 自前.
- Put the evidence that this commit predates the trials in the private record.
- Always measure the baseline from that commit, including after the switch.
- Write the commit in the public review record next to the tool version.

### m1 (Minor): The new bullet contradicts the 道具 bullet and removes the only positive control for the threshold.
- Evidence:
  - Line 61 still requires, before the tool is used, that "試作より前に書いた色付きの描画の同じ部品の定数が通ること". If that fails, line 61 requires lowering the threshold down to the 0.05 floor and then "止めて、owner に聞く".
  - Line 62 says the coloured eye does not pass even at 0.05. It never says that it amends line 61, so a reviewer who follows line 61 literally must not use the tool.
  - Once the coloured values pass only through 自前, nothing calibrates 0.1 against independently written values. The premise even says that independent values fall at 0.017–0.083.
  - Expression overrides and new parts are therefore expected to fail often. They cannot be waived, so the only path is rewriting them until they are more than 0.1 from every set.
- Fix:
  - Amend line 61 so that the coloured-drawing control is evaluated under the 自前 rule.
  - State that 0.1 is kept without an independent positive control, and that false failures are resolved by rewriting.

### m2 (Minor): "同じ人物・同じ表情" and "群の値が等しい" are not defined for the cases that will actually come up.
- Evidence:
  - (a) Mixed groups: some values equal the coloured value and some are new. Is the group 自前, or is the whole group checked at 0.1, including the copied coloured values that are known to sit near trial sets?
  - (b) The extra six expressions: in the coloured drawing they map to a base expression (`EXTRA_OF`: shy→smile, blank→surprise, …). The line art draws its own (`><`, dot eyes). Which coloured value is "the same expression"?
  - (c) A line expression may keep a neutral value that the coloured expression overrides. For example, coloured `smile` sets `hMul 0.72, squint 0.6`. The kept value equals coloured `neutral` but not coloured `smile`, so it gets the 0.1 check even though its origin is pre-trial.
  - (d) Some groups have no coloured counterpart: the double lid, the flick, and the tapered lid thickness. They are presumably "新しく足した部品", but the text does not say so.
  - (e) The rationale covers eyes only, but the rule applies to any group.
- Fix: Define 自前 per group as "every value equals the pinned coloured value for that character in the expression the coloured renderer draws for that name (via `EXTRA_OF`)", or a definition the owner prefers. State that mixed and new groups go to the 0.1 check, and say whether the rule covers parts other than eyes.

### m3 (Minor): PROVENANCE and the records do not reflect values reused through 自前.
- Evidence:
  - The D5 row still says "Written by … from the verbal geometry spec … no coordinates copied" for a part whose values were taken from the coloured part. ADR 0001 D6 item 3 requires the row to record what was referred to.
  - The public record gets only a count of 自前 groups. The private record is not told to list which groups were 自前, against which coloured values and commit, so the result cannot be reproduced.
- Fix: Add "values of groups … reused from <coloured part> @ <commit>" (or "(parameters; N groups 自前)") to the PROVENANCE wording. List the groups and baseline values in the private record under the same numbers.

### nit 1: The bullet changes how three eye groups are measured, but the bullets it changes are not updated.
"目の開き・瞳・大きいハイライトの群は、試作が描いた SVG から…測る" changes two earlier bullets:
- the "何と" bullet, which says to compare with the trial records and fit results;
- the "何の数値を" bullet, which says to take the constants from the code.

Move the sentence to those bullets, or reference it from them.

### nit 2: The status line says "owner 決定" but has no review count.
The other revisions on the status line record their review rounds. Update the line after convergence.

## Verdict
converged: no (Blocker 0 / Major 2 / Minor 3 / nit 2)
