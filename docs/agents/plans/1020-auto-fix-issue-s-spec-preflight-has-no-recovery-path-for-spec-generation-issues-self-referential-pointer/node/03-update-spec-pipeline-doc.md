# Update the spec-pipeline architecture doc

`docs/agents/architecture/spec-pipeline.md`'s "## Fix-step preflight" section documents `SpecPreflight`'s verdict table and is the one place this contract is written down; keep it in sync with step 01's code change.

- In the verdict table (the `| # | Issue pointer | Plan | Verdict | SUMMARY |` table, rows 1–6d), add a new row right after row 1, e.g. numbered `1b`:

  | # | Issue pointer | Plan | Verdict | `SUMMARY` |
  | --- | --- | --- | --- | --- |
  | 1b | `not_ready` (`missing`, hub evidence `history: none`), issue carries the `Spec Generation` label | not read | `ok` | empty |

  Leave row 1 itself unchanged, but add a one-clause note right after the table (or inline in the row 1 cell) that row 1b takes precedence over row 1 for this one case.
- Add one short paragraph after the table naming the exemption precisely: the four-part test (`result.state === 'not_ready'`, `reason: 'missing'`, the hub's git evidence `history: 'none'`, and the `Spec Generation` label present on the issue — see `issue-tags.md#spec-type-labels` for where that label is defined), that it is exactly this narrow and never covers `partial`, `invalid`, `history: 'deleted'` or `history: 'unknown'`, and that it self-tightens the moment the hub exists on disk because the next preflight call then resolves `ready` and falls through to rows 2–6 unchanged.
- In the prose just above the table that currently reads "It fetches the live issue body (the pointer's authority), resolves it, and reads the plan through `SpecDrift`", add a clause noting it also reads the issue's labels, for this one exemption only.
- No other section needs a change: "`auto-fix-issue` consumption", "`auto-resolve-issue` PR-phase consumption", "Stale-plan recovery" and the automation/spec-dialogue sections all describe `SpecPreflight` only by reference to "the fix-step preflight" as a whole, so they stay accurate once this section is updated — the PR-phase preflight picks up the exemption automatically, with nothing to document separately, since it calls the same `SpecPreflight.inspect`.

## Files to Change

- `docs/agents/architecture/spec-pipeline.md` — add the new verdict-table row and the two explanatory clauses described above, inside "## Fix-step preflight".
