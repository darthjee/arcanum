# Scripter Plan: Spec-first split flow: "blocked by" ordering at queue entry and pop

Main plan: [plan.md](plan.md)

## Shared contracts

Produces `arcanum/_lib/issue_blockers.sh` and the `migration-status.json` entry. Implements the shell side of the push/save entry-check output exactly as in [plan.md](plan.md#shared-contracts), byte-identical to node's native path. Relies on node's `issue-blockers` command and shared's config key.

## Steps

- [01 — issue_blockers.sh shim and status entry](scripter/01-issue-blockers-shim.md)
- [02 — Shell entry check in push/save](scripter/02-shell-entry-check.md)
- [03 — Shell tests](scripter/03-shell-tests.md)

## CI Checks

- `core`: `yarn test` in `core/` (the parity and engine-dispatch specs exercise the shell scripts).
- shellcheck on the changed scripts, if CI runs it.

## Notes

- The shell push must not re-implement the satisfaction rule. It consumes `SATISFIED=` from the shim and only computes "ahead" and the messages.
