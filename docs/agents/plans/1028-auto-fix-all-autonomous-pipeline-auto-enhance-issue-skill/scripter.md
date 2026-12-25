# scripter Plan: Auto-fix-all autonomous pipeline: auto-enhance-issue skill

Main plan: [plan.md](plan.md)

## Shared contracts

`arcanum/_lib/trusted_comments.sh <repo_path> <id>` dispatches the `trusted-comments` entrypoint (implemented by `node`) and passes its output and exit code through unchanged.

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Add the native-only shim
Follow `arcanum/_lib/issue_body_push.sh`: `engine_dispatch --native-only --needs=global-config,gitconfig,gh HOME`, with the repo path as the first native argument and no `*_shell.sh` twin. Mark the entrypoint `"native"` and add its row to the migration status table.
Relies on: [autonomous-flow.md#wrapper-design](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#wrapper-design)

## Files to Change
- `arcanum/_lib/trusted_comments.sh` — new shim (executable).
- `arcanum/_lib/migration-status.json` — `"trusted-comments": "native"`.
- `docs/agents/architecture/entrypoint-migration-status.md` — new row for #1028.
