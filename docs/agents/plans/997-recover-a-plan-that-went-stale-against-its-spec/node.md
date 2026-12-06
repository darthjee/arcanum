# Node Plan: Recover a plan that went stale against its spec

Main plan: [plan.md](plan.md)

## Shared contracts

The node agent produces contract 1 (the `plan-recovery` command: registration, arguments, output lines, exit codes and diff baseline), the native half of contract 2 (`--if-exists` / `STATUS=absent` in `auto-fix-all-checkout-from-main`), and contract 3 (the new preflight hint `; run /plan-issue <issue_id> to re-plan or re-stamp`). See [plan.md](plan.md#shared-contracts) for the exact text. scripter provides the `arcanum/_lib/plan_recovery.sh` shim, the `migration-status.json` entry and the `checkout_from_main_shell.sh` twin.

## Steps

- [01 — Change the preflight hint](node/01-preflight-hint.md)
- [02 — Add the plan-recovery command](node/02-plan-recovery-command.md)
- [03 — Add --if-exists to checkout-from-main](node/03-checkout-if-exists.md)
- [04 — Document the recovery in spec-pipeline.md](node/04-document.md)

## CI Checks

- `core/`: `make core-check` (lint and tests; CI jobs: `checks`, `test`)

## Notes

- The `spec changed since planning:` prefix is the orchestrators' contract. Do not change it, only the text after it.
- Reuse `SpecPreflight` and `SpecDrift` in-process. Do not re-derive the verdict, so `plan-issue` and the fix step can never disagree about staleness.
- Follow `SpecDialogue`'s pattern for the TTY menu (`TtyPrompt`, `ARCANUM_TTY_DEVICE`, sanitizing terminal output, exit codes `3`/`4`/`130`, no JS SIGINT handler).
