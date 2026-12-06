# Node Plan: Spec revision stamp in plans and drift check

Main plan: [plan.md](plan.md)

## Shared contracts

Implement exactly the contracts in [plan.md](plan.md#shared-contracts): the command name and registry entry, the revision format, the stamp-line parsing rules and the output. The `scripter` shim forwards `<repo_path>` first and then the raw arguments, so `run(...args)` receives either `(<plan_dir>)` or `('--stamp', <hub_path>)`.

## Steps

- [01 — Spec revision hashing](node/01-spec-revision.md)
- [02 — spec-drift command](node/02-spec-drift-command.md)
- [03 — Engine-dispatch routing spec](node/03-engine-dispatch-spec.md)

## CI Checks
- `core/`: `make core-check` (lint and test; CI jobs: the `core` test and lint jobs)

## Notes
- Reuse `SpecResolver` for the hub and parts. Do not re-implement the part discovery or the confinement: resolve the hub through `resolver.resolve(SpecHubPointer.format(hub))`, after first checking `SpecHubPointer.isHubPath(hub)` so a bad path is a clean error rather than a `format` throw.
- `SpecResolver` searches git evidence and fold footers only for `missing`. That is acceptable here, but the drift command needs only `state`, `reason`, `hub` and `parts`.
