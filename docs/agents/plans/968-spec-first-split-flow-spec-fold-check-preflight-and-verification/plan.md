# Plan: Spec-first split flow: spec_fold_check preflight and verification

Issue: [968-spec-first-split-flow-spec-fold-check-preflight-and-verification.md](../../issues/968-spec-first-split-flow-spec-fold-check-preflight-and-verification.md)

## Overview
Add the native-only, read-only `spec-fold-check` command. Its preflight checks a pipeline spec on the base ref before the fold edits anything. Its `--verify` mode checks the fold PR's working tree after the fold. `node` builds the command, its pure helpers, the paginated open-issue listing, the specs and the doc updates. `scripter` adds the thin shim and the migration-status entry.

## Agents involved

- [node](node.md)
- [scripter](scripter.md)

## Shared contracts

- **Command name:** `spec-fold-check`, registered in `core/lib/core/commands.js` as `{ module: 'commands/shared/SpecFoldCheck.js', method: 'run', context: 'repo' }`.
- **Native argv** (after `<repo_path>`, which the `context: 'repo'` dispatcher consumes): `<hub path> <fold issue>` for the preflight, or `--verify <hub path> <fold issue>`.
- **Shim:** `arcanum/_lib/spec_fold_check.sh <repo_path> [--verify] <hub path> <fold issue>` → `engine_dispatch "$REPO_PATH" spec-fold-check "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"`.
- **stdout / exit:**
  - pass: `STATUS=pass\n`, exit `0`;
  - refusal: `STATUS=fail\n` then one `FAIL=<check>: <detail>\n` per failure, exit `1` (thrown as `DispatchFailure(stdout, 1)`). `<check>` ∈ `open-pointers`, `complete-map`, `listed-files`, `destinations`, `status`, `fold-issue` (preflight); `spec-files`, `index-row`, `footer` (verify);
  - operational error (usage, failed fetch, unreadable base ref): `arcanum: <message>` on stderr, exit `1`, **no** `STATUS=` line.
- **`arcanum/_lib/migration-status.json`:** `"spec-fold-check": "native"`.
