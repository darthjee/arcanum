# Scripter Plan: Spec preflight in auto-fix-issue

Main plan: [plan.md](plan.md)

## Shared contracts

### Command

- Name: `spec-preflight`, native-only, registered in `core/lib/core/commands.js` as `'spec-preflight': { module: 'commands/shared/SpecPreflight.js', method: 'run', context: 'repo' }`.
- Shim: `arcanum/_lib/spec_preflight.sh <repo_path> <issue_id> <plan_dir>`, ending with
  `engine_dispatch "$REPO_PATH" spec-preflight "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"` (the same needs as `spec_resolve.sh`: it fetches the issue body and reads git evidence).
- `arcanum/_lib/migration-status.json`: `"spec-preflight": "native"`.
- `<plan_dir>` is repo-relative (e.g. `docs/agents/plans/994-spec-preflight-in-auto-fix-issue`), as `resolve_plan_paths.sh` prints `PLAN_DIR`.


## Implementation Steps

### Step 1 — `spec_preflight.sh` shim

Add `arcanum/_lib/spec_preflight.sh`, a copy of `arcanum/_lib/spec_resolve.sh`'s shape: header comment (native-only, no shell twin, `--needs=global-config,gitconfig,gh`, `HOME` forwarded, usage `spec_preflight.sh <repo_path> <issue_id> <plan_dir>`, output passed through from `core/bin/arcanum spec-preflight`), argument check (repo path, id and plan dir all present, else usage on stderr and exit 1), then the `engine_dispatch` line from the contract. Make it executable.

### Step 2 — Migration status

Add `"spec-preflight": "native"` to `arcanum/_lib/migration-status.json`, next to `"spec-drift"` and `"spec-fold-check"`.

## Files to Change

- `arcanum/_lib/spec_preflight.sh`: new shim.
- `arcanum/_lib/migration-status.json`: new entry.

## CI Checks

- `core`: `make core-check`. The node routing spec `core/spec/bin/specPreflightEngineDispatch_spec.js` runs this shim end to end (CI job: `test`).

## Notes

- There is no shell implementation and no parity spec: the command is native-only.
