# Scripter Plan: Recover a plan that went stale against its spec

Main plan: [plan.md](plan.md)

## Shared contracts

The scripter agent produces the `arcanum/_lib/plan_recovery.sh` shim and the `"plan-recovery": "host-only"` entry in `arcanum/_lib/migration-status.json` (contract 1). It also produces the shell twin of `checkout_from_main.sh --if-exists` with `STATUS=absent` (contract 2). It relies on node's native `plan-recovery` command and native `--if-exists`, which must stay in parity with the twin. See [plan.md](plan.md#shared-contracts) for the exact interface.

## Implementation Steps

### Step 1 — Add the plan_recovery.sh shim

Add `arcanum/_lib/plan_recovery.sh`, a thin `engine_dispatch` shim with the same shape as `arcanum/_lib/spec_dialogue.sh`: native-only, host-only, `--needs=global-config,gitconfig,gh` (it fetches the issue body through the preflight and runs `git log` / `git diff`), forwarding `HOME`, and passing `<repo_path>` as the first native argument. The header documents the usage `plan_recovery.sh <repo_path> <issue_id> <plan_dir> [--diff | --restamp | --replan]` and the exit codes (`0`, `1`, `2` rejected action flag, `3` chat, `4` no TTY, `130` SIGINT). Validate that the three positional arguments are present, as the other shims do. Add `"plan-recovery": "host-only"` to `arcanum/_lib/migration-status.json`, next to `spec-dialogue`.

### Step 2 — Add --if-exists to checkout_from_main

Update the usage line and argument check of `auto-fix-all/scripts/checkout_from_main.sh` to accept an optional `--if-exists`, and forward it. In `auto-fix-all/scripts/checkout_from_main_shell.sh`, after the fetch, when the flag is given and neither `refs/heads/issue-<id>` nor `refs/remotes/origin/issue-<id>` exists, print `BRANCH=issue-<id>` and `STATUS=absent` and exit `0`. Otherwise run unchanged. Reject any other extra argument. Output must match node's native side byte for byte (parity specs in `core/spec/bin/autoFixAllCheckoutFromMainParity/`).

## Files to Change
- `arcanum/_lib/plan_recovery.sh` — new shim.
- `arcanum/_lib/migration-status.json` — `"plan-recovery": "host-only"`.
- `auto-fix-all/scripts/checkout_from_main.sh` — usage and forwarding of `--if-exists`.
- `auto-fix-all/scripts/checkout_from_main_shell.sh` — `STATUS=absent` handling.

## CI Checks
- `core/`: `make core-check` (the shim's engine-dispatch spec and the checkout parity specs run there; CI jobs: `checks`, `test`)

## Notes
- No shell implementation of `plan-recovery` (native-only), so no `*_shell.sh` twin.
