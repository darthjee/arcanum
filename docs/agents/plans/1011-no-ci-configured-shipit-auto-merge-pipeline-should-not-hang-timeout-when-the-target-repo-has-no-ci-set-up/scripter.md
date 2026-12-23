# Scripter Plan: No CI configured: shipit auto-merge pipeline should not hang/timeout when the target repo has no CI set up

Main plan: [plan.md](plan.md)

## Shared contracts

- Reads the `auto-fix-all.ci_configured` key (boolean, default `true`) directly via `config_chain_read` — same convention as the existing `ignored_check_patterns`/`ci_timeout_minutes` reads in this file. No dependency on `shared`'s `keys.json` registration landing first (the shell side resolves the chain itself), but both should land together since the registry entry is what `arcanum config` and docs rely on.
- When `ci_configured` is `false` and `$filtered.check_runs` is empty on the very first poll, `poll_once` must print exactly `passed\n` and exit `0` — byte-identical to `PrChecker.js`'s equivalent short-circuit (owned by `node`), per the existing parity suite.

## Implementation Steps

### Step 1 — Add the `ci_configured` short-circuit to `wait_ci_shell.sh`

- Read the new key next to the existing `ignored_json`/`timeout_minutes` reads: `ci_configured_json=$(config_chain_read "." auto-fix-all ci_configured)`, defaulting to `true` when absent or not a valid boolean literal.
- In `poll_once` (or inside `CLASSIFY_FILTER`, whichever keeps the zero-check-runs case clearest), add a branch for `($runs | length) == 0`: when `ci_configured` is `false`, print `passed` immediately and return success, without calling `commit_older_than_cap`. When `ci_configured` is `true` (the default), fall through to today's unchanged `use-commit-date` → `commit_older_than_cap` path.

### Step 2 — Update header comments

Update the header comments of `wait_ci_shell.sh`, `wait_ci.sh`, `wait_ci_and_merge_shell.sh` and `wait_ci_and_merge.sh` to document the new `auto-fix-all.ci_configured` key and the immediate-`passed` behavior it triggers. No functional change is needed in the `wait_ci_and_merge*` pair beyond the comment — both already proceed on `passed`.

## Files to Change

- `auto-fix-all/scripts/wait_ci_shell.sh` — read `ci_configured`, add the short-circuit, update the header comment.
- `auto-fix-all/scripts/wait_ci.sh` — header comment only.
- `auto-fix-all/scripts/wait_ci_and_merge_shell.sh` — header comment only.
- `auto-fix-all/scripts/wait_ci_and_merge.sh` — header comment only.

## CI Checks

- repo root: `make shell-test` (CI job: `shell-tests`)

## Notes

- There is no standalone shell `test_*.sh` for `wait_ci_shell.sh` today — its shell-side coverage comes entirely through `node`'s parity spec (`core/spec/bin/autoFixAllWaitCiParity`), which invokes this script directly as a subprocess. Coordinate with `node` so the parity scenario and this short-circuit land together.
