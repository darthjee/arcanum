# Scripter Plan: Spec-first split flow: spec consumption in discuss-issue, plan-issue and auto-plan-issue

Main plan: [plan.md](plan.md)

## Shared contracts

You produce the shell side of `commit_plan.sh --extra-path` exactly as defined in [plan.md](plan.md#commit_plansh---extra-path): repeatable, after the five positionals, each path under `docs/agents/specs/`, no `..`, not absolute, existing; any violation exits `1` with nothing staged; valid paths go into the same plan commit. The node agent implements the native side to the same contract; the parity spec must keep passing.

## Implementation Steps

### Step 1 — `--extra-path` in the shell twin and the shim
- `auto-plan-issue/scripts/commit_plan_shell.sh`: parse optional repeated `--extra-path <p>` after the five positionals; validate every path before touching the index (all-or-nothing); `git -C "$REPO_PATH" add` the plan dir and each extra path, then commit as today. Update the header's usage and behaviour contract.
- `auto-plan-issue/scripts/commit_plan.sh` (shim): update the usage line and header comment; it already forwards `"$@"`, so check `engine_dispatch`'s `--path-arg`/docker mount handling still covers the extra paths (they live inside the repo mount, so no new mount is expected).

### Step 2 — Shell-side coverage
Extend whatever shell-side spec/fixture exercises `commit_plan_shell.sh` (the parity spec runs both engines) with: no flag (unchanged), one and two valid extra paths in one commit, and each rejection (outside `docs/agents/specs/`, `..`, absolute, missing) leaving the index untouched. Coordinate the fixture cases with the node agent so both engines run the same table.

## Files to Change
- `auto-plan-issue/scripts/commit_plan_shell.sh` — parse, validate and stage `--extra-path`.
- `auto-plan-issue/scripts/commit_plan.sh` — usage/header.
- `core/spec/bin/autoPlanIssueCommitPlanParity_spec.js` — shared parity cases (with node).

## CI Checks
- `core`: `make core-test` / `yarn test` in `core/` (parity and dispatch specs); `shellcheck` on the touched scripts.

## Notes
- Keep the no-flag path byte-for-byte identical; existing callers pass no flag.
