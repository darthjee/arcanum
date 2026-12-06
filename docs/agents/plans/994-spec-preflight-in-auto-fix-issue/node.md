# Node Plan: Spec preflight in auto-fix-issue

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

### Step 1 — `SpecPreflight` command

- In `core/lib/commands/shared/SpecDrift.js`, expose the check as a public method `async check(planDir)` that returns `{ hub, stamped, revision, drift }` (the values `#check` formats today), and make `run()` format its result. The `spec-drift` output must not change: the existing `SpecDrift_spec.js` and `specDriftEngineDispatch_spec.js` must pass unchanged.
- Add `core/lib/commands/shared/SpecPreflight.js`, constructed like `SpecResolve` (`repoContext`, injectable `githubIssueService`, `resolver`, `drift` (a `SpecDrift`)). `run(issueId, planDir)`:
  1. Validate the arguments (numeric id, non-empty plan dir not starting with `-`), else throw the usage error `Usage: spec-preflight <repo_path> <issue_id> <plan_dir>`.
  2. Fetch the issue body and resolve it with `resolver.explain(...)`, exactly as `SpecResolve` does.
  3. Read the plan with `drift.check(planDir)` only when the rules need it (rules 2 to 6). Reading the plan's `Spec:` line for rules 2 to 5 comes from `check()`'s `hub` (`null` gives `drift: 'no_spec'`).
  4. Apply the verdict rules from the shared contracts, in order, and print the two lines.
- Register `spec-preflight` in `core/lib/core/commands.js` (with the native-only/`context: 'repo'` entries and the header comment that lists the spec commands), and add it to the expected list in `core/spec/lib/core/commands_spec.js`.
- Add `core/spec/lib/commands/shared/SpecPreflight_spec.js`, with the resolver, GitHub service and drift injected, covering: every row of the verdict table, the hint built from a plan dir with and without a trailing `/`, rule 1 for each reason (`missing`, `partial`, `invalid`), with the summary asserted against the string `auto-plan-issue` would build from `spec-resolve`'s `REASON`/`SOURCE_LINE`/`MESSAGE`, the usage errors, and an error from `check()` (no `plan.md`) bubbling up.

### Step 2 — Routing spec and docs

- Add `core/spec/bin/specPreflightEngineDispatch_spec.js`, modelled on `specResolveEngineDispatch_spec.js` (fake `gh` serving the issue body) and `specDriftEngineDispatch_spec.js` (seeded hub, parts and plan). Run the real `arcanum/_lib/spec_preflight.sh` shim end to end in each `engine.mode`, asserting an `ok` and a `changed` verdict, and the `native` + "not docker-ready" warning under `engine.mode=docker`. It depends on the scripter's shim and `migration-status.json` entry.
- `docs/agents/architecture/spec-pipeline.md`: add a `## Fix-step preflight` section after "Plan stamp and drift check" that documents the command, the output, the verdict table, the hint, and its use by `auto-fix-issue` and the orchestrators. Replace the sentence "`auto-fix-issue`'s use of it is defined by #994" with a link to the new section.
- `docs/agents/architecture/entrypoint-migration-status.md`: add the `spec-preflight` | `native` | #994 row next to `spec-resolve`.
- `docs/agents/architecture/script-engine.md`: add the shared `spec-preflight` command (#994, shim `arcanum/_lib/spec_preflight.sh`) to the list of native-only commands, next to `spec-fold-check`. This is a list entry only; the contract does not change.

## Files to Change

- `core/lib/commands/shared/SpecDrift.js`: public `check()`.
- `core/lib/commands/shared/SpecPreflight.js`: new.
- `core/lib/core/commands.js`: registration.
- `core/spec/lib/core/commands_spec.js`: expected command list.
- `core/spec/lib/commands/shared/SpecPreflight_spec.js`: new.
- `core/spec/bin/specPreflightEngineDispatch_spec.js`: new.
- `docs/agents/architecture/spec-pipeline.md`, `docs/agents/architecture/entrypoint-migration-status.md`, `docs/agents/architecture/script-engine.md`: docs.

## CI Checks

- `core`: `make core-check` (CI jobs: `test`, `checks`).

## Notes

- `auto-plan-issue/steps/run.md` keeps building its `spec not ready:` summary by hand. The unit spec pins byte equality with that string instead of moving `auto-plan-issue` onto the command, which would be outside this issue's scope.
- The recovery hint names the real plan directory (`<id>-<slug>`), not `docs/agents/plans/<id>/` as the issue text loosely wrote.
