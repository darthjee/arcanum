# Scripter Plan: Spec-first split flow: spec_fold_check preflight and verification

Main plan: [plan.md](plan.md)

## Shared contracts

- Shim `arcanum/_lib/spec_fold_check.sh <repo_path> [--verify] <hub path> <fold issue>` dispatches the native-only `spec-fold-check` command with `--needs=global-config,gitconfig,gh HOME`, forwarding `"$REPO_PATH" "$@"` unchanged.
- Output and exit code pass through unchanged: `STATUS=pass` (exit 0), `STATUS=fail` + `FAIL=` lines (exit 1), or `arcanum: <message>` on stderr (exit 1, no `STATUS=`).
- `arcanum/_lib/migration-status.json` gets `"spec-fold-check": "native"`.

## Implementation Steps

### Step 1 — Add the shim
Create `arcanum/_lib/spec_fold_check.sh`, modelled on `arcanum/_lib/spec_resolve.sh`: the same header comment structure (native-only, no `*_shell.sh` twin, why each `--needs` entry is declared, usage, output and exit contract, and links to `docs/agents/architecture/script-engine.md` and `docs/agents/specs/spec-first-split-flow/fold.md`), `set -euo pipefail`, a usage check that `<repo_path>` and at least one further argument are present, `shift`, then `engine_dispatch "$REPO_PATH" spec-fold-check "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"`. The full argument validation (`--verify`, hub path shape, numeric issue) stays in the native command. Make it executable.

### Step 2 — Register the migration status
Add `"spec-fold-check": "native"` to `arcanum/_lib/migration-status.json`, next to `spec-resolve` / `issue-blockers`, so `engine.mode=docker` runs it natively with the usual warning.

## Files to Change
- `arcanum/_lib/spec_fold_check.sh` — new thin shim.
- `arcanum/_lib/migration-status.json` — new `native` entry.

## CI Checks
- shell: `shellcheck arcanum/_lib/spec_fold_check.sh`, and whatever existing spec checks that every `migration-status.json` entry has a registered command and shim (run the `core` suite: `make core-test` or `cd core && yarn test`).

## Notes
- No `*_shell.sh` twin: the command is native-only.
