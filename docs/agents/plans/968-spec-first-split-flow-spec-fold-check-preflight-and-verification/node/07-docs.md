# Docs
Record what this issue adds beyond the spec, so the spec stays the source of truth (it wins on technical detail).

- `docs/agents/specs/spec-first-split-flow/fold.md`, section "Preflight: `spec_fold_check`":
  - The usage line: `spec_fold_check <hub path> <fold issue>`.
  - The preflight reads the hub, its parts and the topic directory from the base ref (the configured safe branch), so a re-run after an interrupted fold is still checkable.
  - Listed files: a listed part that is absent at the base ref is refused, and symlinks are reported as unlisted.
  - Destinations: a destination inside `docs/agents/specs/` is refused, and so is an absolute path.
  - The output contract: `STATUS=pass` (exit 0); `STATUS=fail` + one `FAIL=<check>: <detail>` per failure (exit 1); errors exit non-zero with no `STATUS=` line.
  - Leave the Status row as it is: #945's status PR owns that change.
- `fold.md`, section "Post-fold verification": it runs on the fold PR's working tree, and has the same output contract with the `spec-files`, `index-row` and `footer` checks.
- `docs/agents/specs/spec-first-split-flow/testing.md`, Fold table: rows for a listed part absent at the base ref, a destination under `docs/agents/specs/`, and a preflight run after the spec files were deleted on the branch (passes, because the base ref is read). Their test column is `spec_fold_check` spec.
- `docs/agents/architecture/script-engine.md`: add the shared read-only `spec-fold-check` command (#968, shim `arcanum/_lib/spec_fold_check.sh`) to the native-only list, next to `spec-resolve`.
- `docs/agents/architecture/entrypoint-migration-status.md`: add the row `` | `spec-fold-check` | `native` | #968 | ``.

## Files to Change
- `docs/agents/specs/spec-first-split-flow/fold.md`
- `docs/agents/specs/spec-first-split-flow/testing.md`
- `docs/agents/architecture/script-engine.md`
- `docs/agents/architecture/entrypoint-migration-status.md`
