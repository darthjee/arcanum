# Scripter Plan: wait_ci.sh / wait_ci_and_merge.sh can hang forever; shipit wait should not die or hang

Main plan: [plan.md](plan.md)

## Shared contracts

Implement in shell exactly the [Per-call deadline](plan.md#per-call-deadline) and [Output contract](plan.md#output-contract-stdout-exit-code-stays-0-for-every-outcome) from plan.md, reading the cap from `auto-fix-all.ci_timeout_minutes` via `config_chain_read` (fallback `60`). Native (`node`) must produce byte-identical stdout.

## Implementation Steps

### Step 1 — Bounded loop and new outcomes in `wait_ci_shell.sh`

- Read `ARCANUM_WAIT_CI_DEADLINE_SECONDS` (default `540`; non-integer → `540`) and the cap (minutes → seconds). Record the start time with bash `SECONDS`.
- Restructure the loop body as one poll, then a classification following the contract order: no runs → commit-date check (`gh api repos/${REPO_SLUG}/commits/${sha} -q .commit.committer.date`); `failed`; `stuck`; `passed` (counting `success`/`neutral`/`skipped`); `timeout` (earliest `started_at`, computed in `jq` with `fromdateiso8601` and `now`). Undecided polls, and every transient `gh`/`jq` failure, fall through to the deadline check: if `SECONDS - start >= deadline`, print `pending` and exit 0, otherwise `sleep 5` and loop again. Note that `deadline=0` means exactly one poll.
- Keep the `ignored_check_patterns` filtering as is. Rewrite the header comment to describe the five outcomes, the deadline env var and the cap key.

### Step 2 — Pass outcomes through and allowlist the env var

- `wait_ci_and_merge_shell.sh`: no logic change (it already merges only on `passed` and echoes everything else). Update its header to list the new outcomes.
- `wait_ci.sh` and `wait_ci_and_merge.sh` shims: add `ARCANUM_WAIT_CI_DEADLINE_SECONDS` to the `engine_dispatch` env allowlist after `HOME`, and update their headers.

## Files to Change

- `auto-fix-all/scripts/wait_ci_shell.sh`: deadline, new outcomes, header.
- `auto-fix-all/scripts/wait_ci_and_merge_shell.sh`: header only.
- `auto-fix-all/scripts/wait_ci.sh`: env allowlist, header.
- `auto-fix-all/scripts/wait_ci_and_merge.sh`: env allowlist, header.

## CI Checks

- `core/`: `cd core && yarn test` (CI job: `test`) runs the shell-vs-native parity specs that exercise these scripts. Coordinate with `node`, which writes those specs.
- `shellcheck` on the changed scripts, if the repo's lint setup runs it.

## Notes

- Use `jq`'s `now`, not `date`, so specs and macOS/GNU behave the same.
- Make sure a `gh api` failure on the commit-date call is treated as undecided, never as `timeout`.
