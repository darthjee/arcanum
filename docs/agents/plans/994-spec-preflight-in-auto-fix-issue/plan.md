# Plan: Spec preflight in auto-fix-issue

Issue: [994-spec-preflight-in-auto-fix-issue.md](../../issues/994-spec-preflight-in-auto-fix-issue.md)

## Overview

Add a native-only `spec-preflight` command that composes the spec resolver and the drift check into one ok/fail verdict with an exact summary string. `auto-fix-issue` runs it after the branch bootstrap on every run (resumes included, `pr_published` excepted) and fails with that summary unchanged. `auto-resolve-issue` and `auto-fix-all` treat the three spec prefixes from the fix step as `spec-blocked`.

## Agents involved

- [node](node.md): the `SpecPreflight` command, its registration, its specs, and the core-side docs.
- [scripter](scripter.md): the `spec_preflight.sh` shim and its `migration-status.json` entry.
- [skill-writer](skill-writer.md): `auto-fix-issue`'s preflight step and the orchestrators' `spec-blocked` handling.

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
