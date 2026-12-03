# Scripter Plan: Spec-first split flow: shared spec resolver

Main plan: [plan.md](plan.md)

## Shared contracts

You produce the shim and the status entry; `node` produces the `spec-resolve` command they route to.

- **Shim:** `arcanum/_lib/spec_resolve.sh <repo_path> <issue_id> [--json]`. Its body is the single line `engine_dispatch "$REPO_PATH" spec-resolve "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"`, after the argument check (no `<repo_path>` or no `<issue_id>`: usage on stderr, exit `1`).
- **Status entry:** `arcanum/_lib/migration-status.json` gets `"spec-resolve": "native"`.
- The output and exit codes pass through unchanged from `core/bin/arcanum spec-resolve`; see [plan.md](plan.md#shared-contracts).

## Implementation Steps

### Step 1 — Native-only shim and migration status
Create `arcanum/_lib/spec_resolve.sh`, modelled on `arcanum-check-config/scripts/check_config.sh`: `set -euo pipefail`, the argument check, `source "${SCRIPT_DIR}/engine_dispatch.sh"`, and the `engine_dispatch` line from the contract.
- Its header comment states: native-only with no `*_shell.sh` twin; status `native`, so under `engine.mode=docker` it runs native on the host with a warning; the usage; and that output and exit codes pass through.
- `gh` and `gitconfig` are needed because the command fetches the issue body from GitHub and runs `git log`.
- Make it executable.
- Add `"spec-resolve": "native"` to `arcanum/_lib/migration-status.json`, keeping the file's key order convention.

### Step 2 — Engine docs
- Add the `spec-resolve` row to `docs/agents/architecture/entrypoint-migration-status.md`, following how the other native-only commands are listed (the doc says native-only commands appear there).
- Add `spec-resolve` (shim `arcanum/_lib/spec_resolve.sh`) to the examples in the "Native-only entrypoints" paragraph of `docs/agents/architecture/script-engine.md`.

## Files to Change
- `arcanum/_lib/spec_resolve.sh` — new native-only shim.
- `arcanum/_lib/migration-status.json` — `"spec-resolve": "native"`.
- `docs/agents/architecture/entrypoint-migration-status.md` — new row.
- `docs/agents/architecture/script-engine.md` — mention the new native-only command.

## CI Checks
- `core`: `make core-test` covers the bin-level routing spec that `node` writes for this shim (CI job: `test`).

## Notes
- Do not create a `spec_resolve_shell.sh`: the command is native-only by spec ([resolver.md](../../specs/spec-first-split-flow/resolver.md#properties)).
