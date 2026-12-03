# Node Plan: Spec-first split flow: shared spec resolver

Main plan: [plan.md](plan.md)

## Shared contracts

You produce the `spec-resolve` command, registered as `'spec-resolve': { module: 'commands/shared/SpecResolve.js', method: 'run', context: 'repo' }`, with args `<issue_id> [--json]`. Its stdout `KEY=value` / JSON shapes, `MESSAGE=` wording and exit codes are exactly those in [plan.md](plan.md#shared-contracts). `scripter` produces the `arcanum/_lib/spec_resolve.sh` shim (`engine_dispatch ... spec-resolve "" --native-only --needs=global-config,gitconfig,gh HOME`) and the `"spec-resolve": "native"` status entry that your bin-level routing spec exercises.

## Steps

- [01 — Fold-footer helper](node/01-fold-footer-helper.md)
- [02 — Resolver core: states, confinement, symlinks](node/02-resolver-core.md)
- [03 — Git evidence](node/03-git-evidence.md)
- [04 — Restore](node/04-restore.md)
- [05 — spec-resolve command](node/05-spec-resolve-command.md)
- [06 — Bin-level routing spec](node/06-routing-spec.md)

## CI Checks
- `core`: `make core-lint` and `make core-test`, which run `yarn lint` and `yarn test` in the core container (CI jobs: `checks` / `test`).

## Notes
- The spec is the source of truth ([resolver.md](../../specs/spec-first-split-flow/resolver.md), [pointer.md](../../specs/spec-first-split-flow/pointer.md), [testing.md#resolver](../../specs/spec-first-split-flow/testing.md#resolver)). The issue's "Design decisions" fill the gaps the spec leaves.
- Reuse `SpecHubPointer.parse` for every pointer decision; never re-implement pointer parsing.
- Every git call goes through `execFile` with argument arrays and `--` before paths. Inject `execFileAsync` so specs can force "git missing" and failures.
- Out of scope: the dialogue, the `--restore` / `--fix-path` CLI flags and `RESTORED=` (#962); skill wiring (#963); the push guard (#964); the `Status` check (#967); `spec_fold_check` (#968).
