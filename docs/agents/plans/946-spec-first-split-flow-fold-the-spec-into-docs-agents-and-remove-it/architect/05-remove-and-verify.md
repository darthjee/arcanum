# Remove the spec and verify

Do this last, after the other agents' comment rewrites are in:

1. `git rm -r docs/agents/specs/spec-first-split-flow/`.
2. Remove the `[Spec-first split flow](specs/spec-first-split-flow/specs.md)` row from the `Active specs` table in `docs/agents/specs.md`. Keep the table and the `shell-engine-removal` row.
3. Run `arcanum/_lib/spec_fold_check.sh "$REPO_PATH" --verify docs/agents/specs/spec-first-split-flow/specs.md 946`. Check the shim's usage for where `--verify` goes. It must print `STATUS=pass`, which means the `spec-files`, `index-row` and `footer` checks all pass.
4. Run the reference grep from the plan's "Rules". Only provenance footers may remain.
5. Put the list of spec-versus-code disagreements from step 02 in the PR description.

## Files to Change
- `docs/agents/specs/spec-first-split-flow/`: removed, all 14 files.
- `docs/agents/specs.md`: the index row is removed.
