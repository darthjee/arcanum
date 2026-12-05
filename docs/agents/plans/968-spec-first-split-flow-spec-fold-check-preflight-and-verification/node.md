# Node Plan: Spec-first split flow: spec_fold_check preflight and verification

Main plan: [plan.md](plan.md)

## Shared contracts

- Register `'spec-fold-check': { module: 'commands/shared/SpecFoldCheck.js', method: 'run', context: 'repo' }` in `core/lib/core/commands.js`.
- `SpecFoldCheck#run(...args)` accepts `<hub path> <fold issue>` or `--verify <hub path> <fold issue>`; anything else throws `Error(USAGE)` with `USAGE = 'Usage: spec_fold_check.sh <repo_path> [--verify] <hub path> <fold issue>'`.
- Pass → returns `STATUS=pass\n`. Refusal → throws `DispatchFailure(stdout, 1)` with `STATUS=fail\n` + one `FAIL=<check>: <detail>\n` per failure, checks in table order: `open-pointers`, `complete-map`, `listed-files`, `destinations`, `status`, `fold-issue`; verify: `spec-files`, `index-row`, `footer`.
- `scripter` adds the shim `arcanum/_lib/spec_fold_check.sh` and `"spec-fold-check": "native"` in `arcanum/_lib/migration-status.json`.

## Steps

- [01 — Shared spec-hub parsers](node/01-shared-spec-hub-parsers.md)
- [02 — Paginated open-issue listing](node/02-paginated-open-issue-listing.md)
- [03 — Preflight checks](node/03-preflight-checks.md)
- [04 — Post-fold verification](node/04-post-fold-verification.md)
- [05 — The spec-fold-check command](node/05-spec-fold-check-command.md)
- [06 — Specs](node/06-specs.md)
- [07 — Docs](node/07-docs.md)

## CI Checks
- `core`: `cd core && yarn lint && yarn test` (CI jobs `test` / `checks`; or `make core-test`).

## Notes
- Read-only in both modes: no file writes, no mutating `gh`/REST call. Step 06 asserts this.
- The preflight reads the base ref as it is locally (`git show <safe branch>:<path>`); it does not fetch. The fold's branch bootstrap (`checkout_from_main.sh`) already fetches `origin`. A missing ref is an operational error, not a refusal.
- `Status` passes only on `Implementing` (per #945). The `docs/agents/specs.md` rule saying `Ready` also passes is changed by #945's status PR, not here.
