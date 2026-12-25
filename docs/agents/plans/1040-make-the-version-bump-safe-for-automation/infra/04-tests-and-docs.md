# Tests and docs

Extend `scripts/test_bump_version.sh`. Generator stubs write to the output override when it is set, and `run_bump` accepts the arguments to pass. Compare a full snapshot of the fixture (`cp -R` before, `diff -r` after) wherever the tree must be unchanged.

- No argument: usage, exit `2`, tree unchanged.
- Invalid version (`v1.1.0`, `01.1.0`): exit `2`, tree unchanged.
- Lower version, missing `DEFAULT_VERSION` line, missing README line, failing generator: non-zero exit, tree unchanged.
- Second run with the same version: exit `0`, tree unchanged, including a migration added to `next/` between the runs.
- Half-bumped tree: exit `1`, the differing file named, tree unchanged.

Keep the existing five cases.

In `docs/agents/folder-structure.md`, update the `scripts/` row: `bump-version.sh` takes a required version and has its parts in `scripts/bump-version/`.

## Files to Change
- `scripts/test_bump_version.sh` — new cases.
- `docs/agents/folder-structure.md` — `scripts/` row.
