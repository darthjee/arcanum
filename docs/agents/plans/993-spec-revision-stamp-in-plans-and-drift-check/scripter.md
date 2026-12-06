# Scripter Plan: Spec revision stamp in plans and drift check

Main plan: [plan.md](plan.md)

## Shared contracts

The shim's usage and forwarding, and the `migration-status.json` entry, from [plan.md](plan.md#shared-contracts): `spec_drift.sh <repo_path> (<plan_dir> | --stamp <hub_path>)`, native-only, `"spec-drift": "native"`.

## Implementation Steps

### Step 1 — Add the `spec_drift.sh` shim

Create `arcanum/_lib/spec_drift.sh`, copying the structure and header comment style of `arcanum/_lib/spec_resolve.sh`:
- Its header explains that it is native-only, has no `*_shell.sh` twin, and why it needs only `--needs=global-config` (no `gh` or `gitconfig`: the revision is a content hash and no issue is fetched), with `HOME` forwarded.
- It validates that `<repo_path>` and at least one more argument are present, otherwise prints the usage to stderr and exits 1.
- It dispatches with `engine_dispatch "$REPO_PATH" spec-drift "" --native-only --needs=global-config HOME -- "$REPO_PATH" "$@"`, after `shift`ing the repo path.
- Mark it executable.

### Step 2 — Register the migration status

Add `"spec-drift": "native"` to `arcanum/_lib/migration-status.json`, keeping the keys in their existing order (next to `spec-resolve`).

## Files to Change
- `arcanum/_lib/spec_drift.sh`: new shim.
- `arcanum/_lib/migration-status.json`: new `spec-drift` entry.

## Notes
- If a lint or shellcheck run covers `arcanum/_lib/`, run it on the new shim.
