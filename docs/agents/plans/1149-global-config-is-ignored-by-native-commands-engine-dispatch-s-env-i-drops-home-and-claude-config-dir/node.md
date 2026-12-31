# Node Plan: Forward HOME and CLAUDE_CONFIG_DIR through native dispatch

Main plan: [plan.md](plan.md)

## Shared contracts

- `_engine_dispatch_run_native` always forwards `HOME` and `CLAUDE_CONFIG_DIR` to `core/bin/arcanum`, each only when set and non-empty, without the caller naming them. `env -i` and the explicit allowlist stay for every other variable. A repeated assignment (a shim that already allowlists either name) is harmless.
- The docker dispatch contract does not change.

## Implementation Steps

### Step 1 — Dispatch-level spec
Add a spec under `core/spec/bin/` that goes through `auto-fix-all/scripts/config.sh` (under `engine.mode=native`) with an isolated `HOME` and `CLAUDE_CONFIG_DIR`: a key set only in `$CLAUDE_CONFIG_DIR/arcanum-config.json` is honoured, and so is one set only in `$HOME/.arcanum/config.json`; with neither, the default applies.

### Step 2 — Isolate existing dispatch specs
Run the dispatch specs with an isolated `HOME` and adjust any that only passed because `HOME` was dropped, so the developer's real `gh` auth, git config or global arcanum config never reaches them.

## Files to Change
- `core/spec/bin/` — new spec, plus test-only adjustments

## CI Checks
- `core`: `yarn test` and `yarn lint` (CI jobs: `test`, `checks`)
