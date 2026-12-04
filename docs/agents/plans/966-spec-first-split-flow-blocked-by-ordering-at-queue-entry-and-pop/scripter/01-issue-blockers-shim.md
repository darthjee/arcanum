# issue_blockers.sh shim and status entry

Create `arcanum/_lib/issue_blockers.sh` mirroring `arcanum/_lib/spec_resolve.sh`: header comment (native-only, `--native-only`, `--needs=global-config,gh`, `HOME`, usage `issue_blockers.sh <repo_path> <issue_id>`, output passed through) and `engine_dispatch "$REPO_PATH" issue-blockers "" --native-only --needs=global-config,gh HOME -- "$REPO_PATH" "$@"`. Add `"issue-blockers": "docker"` to `arcanum/_lib/migration-status.json` (next to `spec-resolve`).

## Files to Change
- `arcanum/_lib/issue_blockers.sh` — new shim (executable).
- `arcanum/_lib/migration-status.json` — new key.
