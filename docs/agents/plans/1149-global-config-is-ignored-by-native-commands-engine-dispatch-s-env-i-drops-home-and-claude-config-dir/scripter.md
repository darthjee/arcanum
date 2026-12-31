# Scripter Plan: Forward HOME and CLAUDE_CONFIG_DIR through native dispatch

Main plan: [plan.md](plan.md)

## Shared contracts

- `_engine_dispatch_run_native` always forwards `HOME` and `CLAUDE_CONFIG_DIR` to `core/bin/arcanum`, each only when set and non-empty, without the caller naming them. `env -i` and the explicit allowlist stay for every other variable. A repeated assignment (a shim that already allowlists either name) is harmless.
- The docker dispatch contract does not change.

## Implementation Steps

### Step 1 — Forward the two names
In `_engine_dispatch_run_native`, add `HOME` and `CLAUDE_CONFIG_DIR` to the env assignments when set and non-empty. Update the function header comment (including "On the host it forwards nothing extra") and the `engine_dispatch` note on what native runs receive.

### Step 2 — Extend the shell test
In `arcanum/_lib/test_engine_dispatch.sh`, with isolated temporary locations, resolve a key from each global tier separately through the dispatch function, prove that neither leaks when both are unset or empty, and that an unrelated variable stays stripped.

## Files to Change
- `arcanum/_lib/engine_dispatch.sh` — forwarding and comments
- `arcanum/_lib/test_engine_dispatch.sh` — regression cases

## CI Checks
- `.`: `make shell-test` (CI job: `shell-tests`)
