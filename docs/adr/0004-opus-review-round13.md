# ADR 0004 review (Opus, round 13) — PR #29 D2 "自前の値の規則"

Target: docs/adr-0004-origin-rule @ dd6cd9f88b2947ba062dcc31844c7d02e924b297

## Conclusion
The round-12 Major is resolved. The trial start now counts only the protected inputs: generated reference images and private trial records. PD/CC0 references and the public ADR 0002 spike are excluded, with the reason. Generated images are timed by their signed C2PA records, and file times are rejected. The evidence goes in the private 照合の記録. The missing fallback is now there: if the start is not later than 03:00:58 UTC, the rule is not used and every group goes to 0.1.

The public claims check out:
- `a6b16db` is at 2026-11-23 03:00:58 UTC.
- The stated earliest generated image, 10:54:32 UTC, is 7 h 54 min later ("約 8 時間").
- That time does not conflict with the public history. It falls between the first commit of PR #14 (09:59:54) and its merge (11:48:54), which fits ADR 0002's note that `ai-0001` came from a temporary script.

One Minor remains. ADR 0002 lets a generated image have no C2PA (`provenance_metadata: none`), and the rule does not say how such an image is timed. converged: yes.

## Previous round
- M1 (trial start contradicted by the PD spike and by the temporary-script generation; no fallback): **resolved**.
  - Checked against line 65.
  - The start is defined over "生成した参考画像と非公開の試作の記録".
  - PD/CC0 references and the spike are explicitly not counted ("ADR 0002 が当てはめに使ってよいとしたもの").
  - The untrue "道具の最初の commit より前には作れない" claim is gone.
  - The evidence is named: the C2PA time of every generated image, and the earliest private trial record. It sits in the private 照合の記録.
  - The fallback is in bold: earlier record → no 自前 rule, all groups at 0.1.
  - I also checked that the baseline itself does not derive from the PD spike. The `young`/`mature` eye, brow and mouth values in `a6b16db` are byte-identical to `656a06b` (bootstrap, 00:48:57 UTC). That is before the spike's PR #8 commit (`45a0608`, 01:00:09 UTC). So the baseline is not spike-fitted, even though the PD spike is now excluded anyway.
- n1 (no review count on the status line): **not yet**. The line still reads "PR #29。owner 決定". It should be added at convergence, so it is carried as n1.

## Findings

### m1 (Minor): The rule says how to time a generated image only by its C2PA record. ADR 0002 allows that record to be absent, and the rule does not say what happens then.
- Evidence:
  - ADR 0002 D9 says: "C2PA などの来歴のメタデータは…無いときは、「無かった」と記録する", and the record field is `provenance_metadata` (… "無いときは `none`").
  - `tools/fit/generate.py` `provenance_metadata()` returns `"none"` when the PNG has no `caBX` chunk.
  - `ai-0001` (temporary script) and `ai-0003`–`ai-0005` (ChatGPT UI) were not made by `generate.py`. So nothing in the public text guarantees that they carry C2PA.
  - The rule asks for "すべての生成画像の C2PA の時刻" as evidence. For an image with `none`, that evidence cannot exist. The image is then neither "earlier" nor "later", and the fallback sentence does not cover it. A private checker would not know whether the rule still applies.
  - It is also not said which C2PA time is meant: the signature/TSA time, or an action's `when`.
  - This is Minor and not Major. The stated earliest time (10:54:32 UTC) is consistent with every public date, and all ai rows are dated 2026-11-23 or later. The gap is that an undecidable case is undefined, not that there is a known contradiction.
- Fix: Add one clause: "C2PA が `none` の生成画像は、時刻を示せないので試作の始まりを `a6b16db` より後と示せないものとして扱い、自前の値の規則は使わない(または、その画像がどの試作の入力でもないことを照合の記録に示す)". Also name the C2PA field used, for example the signature time.

### n1 (nit): The status line still has no review count for PR #29. Add "Opus のレビュー 10〜13 回目で収束" (or the final range) when it is merged, as the PR #27 entry does.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 1)
