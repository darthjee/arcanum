# Node Plan: Spec-first split flow: "blocked by" ordering at queue entry and pop

Main plan: [plan.md](plan.md)

## Shared contracts

Produces the `issue-blockers` command and its output contract, and the native push/save entry check. Both are defined in [plan.md](plan.md#shared-contracts). Relies on shared's `auto-fix-all.queue.blocked_policy` key.

## Steps

- [01 — IssueClient blocked_by read](node/01-issue-client-blocked-by.md)
- [02 — IssueBlockers command](node/02-issue-blockers-command.md)
- [03 — Entry check in AutoFixAllQueue push/save](node/03-queue-entry-check.md)
- [04 — Specs](node/04-specs.md)

## CI Checks

- `core`: `yarn test` and `yarn lint` in `core/` (CircleCI core jobs).

## Notes

- `pop` is not changed. The start gate lives in skill prose and uses the shim.
- No `POST` to `dependencies/blocked_by` anywhere. Add a spec assertion.
