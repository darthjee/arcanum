# Skill Writer Plan: Spec preflight in auto-fix-issue

Main plan: [plan.md](plan.md)

## Shared contracts

### Command

- Name: `spec-preflight`, native-only, registered in `core/lib/core/commands.js` as `'spec-preflight': { module: 'commands/shared/SpecPreflight.js', method: 'run', context: 'repo' }`.
- Shim: `arcanum/_lib/spec_preflight.sh <repo_path> <issue_id> <plan_dir>`, ending with
  `engine_dispatch "$REPO_PATH" spec-preflight "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"` (the same needs as `spec_resolve.sh`: it fetches the issue body and reads git evidence).
- `arcanum/_lib/migration-status.json`: `"spec-preflight": "native"`.
- `<plan_dir>` is repo-relative (e.g. `docs/agents/plans/994-spec-preflight-in-auto-fix-issue`), as `resolve_plan_paths.sh` prints `PLAN_DIR`.

### Output

Exit `0` for every verdict, exactly two lines:

```text
PREFLIGHT=ok|fail
SUMMARY=<summary, empty when ok>
```

Exit `1` with `arcanum: <message>` on stderr for a usage error, a failed issue fetch, no `plan.md` in `<plan_dir>`, or an `invalid` hub path read from the plan (the errors `SpecResolve`/`SpecDrift` already raise). An `invalid` pointer **in the issue** is not an error: the resolver returns `not_ready` with reason `invalid`, and that is rule 1.

### Verdict rules (first match wins)

`<plan_dir>` below is the argument with any trailing `/` stripped. `<hint>` is `; delete <plan_dir>/ and re-plan`.

| # | Resolver (issue pointer) | Plan | Verdict | `SUMMARY` |
| --- | --- | --- | --- | --- |
| 1 | `not_ready` | any | `fail` | `spec not ready: <REASON> at <path>; <MESSAGE>` |
| 2 | `none` | no `Spec:` line | `ok` | empty |
| 3 | `none` | `Spec:` line | `fail` | `spec changed since planning: <plan hub><hint>` |
| 4 | `ready` | no `Spec:` line | `fail` | `spec changed since planning: <issue hub><hint>` |
| 5 | `ready` | `Spec:` hub ≠ issue hub | `fail` | `spec changed since planning: <issue hub><hint>` |
| 6a | `ready`, hubs equal | drift `none` | `ok` | empty |
| 6b | `ready`, hubs equal | drift `unstamped` | `ok` | empty |
| 6c | `ready`, hubs equal | drift `changed` | `fail` | `spec changed since planning: <issue hub><hint>` |
| 6d | `ready`, hubs equal | drift `missing` (should not happen) | `fail` | `spec changed since planning: <issue hub><hint>` |

Rule 1's string is byte-identical to the one `auto-plan-issue/steps/run.md` builds by hand: `<REASON>` is the resolver's `reason`; `<path>` is the link target of the pointer line (`result.hub` when set, otherwise the value `SpecHubPointer.parse(source_line)` declares); `<MESSAGE>` is `SpecVerdict.message(result, invalidDetail)`, the same text `spec-resolve` prints as `MESSAGE=`. Newlines in any value are replaced with a space, as `spec-resolve` does.

Hubs are compared as the exact repo-relative strings (`result.hub` vs the plan's `Spec:` link target).

### Prefixes the orchestrators match on

`spec not ready:`, `spec scope divergence:`, `spec changed since planning:`. Only the prefix is a contract; the text after it (including the hint) may change.

## Implementation Steps

### Step 1 — Preflight in `auto-fix-issue`

In `auto-fix-issue/steps/run.md`:

- Add a `## Step 2b — Spec preflight` section between Step 2 and Step 3:

  ```bash
  ../arcanum/_lib/spec_preflight.sh "$REPO_PATH" <id> <PLAN_DIR>
  ```

  > Resolve relative to the `auto-fix-issue` skill folder (the same convention as `../arcanum/_lib/finish_report.sh`).

  - `PREFLIGHT=ok`: continue to Step 3.
  - `PREFLIGHT=fail`: **fail with** `spec preflight`, with `--issue <id>`, passing `SUMMARY` to `finish_report.sh --summary` **exactly as written**, as the whole summary (not wrapped in `<step> failed: <short reason>.`), because `auto-resolve-issue` and `auto-fix-all` recognise spec failures by the prefix. With `NESTED=true`, add `--nested`.
  - Exit `1`: **fail with** `spec preflight` and the error, in the usual `spec preflight failed: <reason>.` form (no spec prefix). With `NESTED=true`, add `--nested`.
  - It records no `issue_state` step.
- Step 0 (resume): after the existing sentence saying Step 1 always re-runs on resume, add that Step 2b also always runs on resume (except `pr_published`), after Step 1 and before jumping ahead, with `PLAN_DIR` re-resolved by `scripts/resolve_plan_paths.sh`. A spec can change between an interrupted run and its resume.
- `### Failed exits`: note that the `spec preflight` failure is the one exception to the `<step> failed: <short reason>.` summary form (see Step 2b).

### Step 2 — Orchestrators

- `auto-resolve-issue/steps/process_one_issue.md`, Step 4 (implement), "If the block has `FINISH_STATUS=failed`": when `FINISH_SUMMARY` starts with `spec not ready:`, `spec scope divergence:` or `spec changed since planning:`, report `OUTCOME=spec-blocked REASON="<FINISH_SUMMARY>"`; any other failure keeps `OUTCOME=blocked AGENT=architect ACTION="<FINISH_SUMMARY>"`. Say that from this step the issue keeps its `working` tag (the swap has happened), the same as a fix-step `blocked`. Step 3 (plan) keeps its two prefixes; only change its tag sentence if needed to make clear it applies to the plan step.
- Update the agent's coordinator line at the top of `process_one_issue.md` if it names only the plan step for spec failures.
- `auto-resolve-issue/SKILL.md` and `auto-fix-all/SKILL.md`, the `### OUTCOME=spec-blocked` sections: "The plan or fix step failed because the declared spec is not ready (`spec not ready: …`), diverges from the issue in scope (`spec scope divergence: …`), or changed since the plan was written (`spec changed since planning: <path>; …`)." The handling is unchanged: no question, no retry, no requeue, no label change, and the reason is reported (`skipped (spec blocked)` in `auto-fix-all`'s summary).

## Files to Change

- `auto-fix-issue/steps/run.md`: Step 2b, the resume note, the failed-exits exception.
- `auto-resolve-issue/steps/process_one_issue.md`: fix-step `spec-blocked` mapping.
- `auto-resolve-issue/SKILL.md`: `spec-blocked` wording.
- `auto-fix-all/SKILL.md`: `spec-blocked` wording.

## Notes

- `skill-reviewer` checks these changes: the logic stays in `spec_preflight.sh`, and the skill only branches on `PREFLIGHT=` and passes `SUMMARY` through verbatim.
- `auto-fix-issue/SKILL.md`'s description needs no change.
