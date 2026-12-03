# Node Plan: wait_ci.sh / wait_ci_and_merge.sh can hang forever; shipit wait should not die or hang

Main plan: [plan.md](plan.md)

## Shared contracts

- Consume `RepoConfig#getCiTimeoutMinutes()` (from `shared`).
- Implement the [Per-call deadline](plan.md#per-call-deadline) and [Output contract](plan.md#output-contract-stdout-exit-code-stays-0-for-every-outcome) natively, with stdout byte-identical to `wait_ci_shell.sh` (written by `scripter`).

## Steps

- [01 — Native outcomes and deadline](node/01-native-outcomes-and-deadline.md)
- [02 — Unit specs](node/02-unit-specs.md)
- [03 — Parity specs and fakes](node/03-parity-specs-and-fakes.md)

## CI Checks

- `core/`: `cd core && yarn lint && yarn test` (CI jobs: `checks`, `test`)

## Notes

- Keep `PrChecker` free of the deadline. It only classifies one poll and returns `null` when undecided. The deadline loop lives in `AutoFixAllWaitCi#run`.
