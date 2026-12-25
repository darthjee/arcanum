# Scripter Plan: Auto-fix-all autonomous pipeline: blocking-questions section writer

Main plan: [plan.md](plan.md)

## Shared contracts

- **Shim** (scripter): `arcanum/_lib/blocking_questions.sh <operation> <repo_path> <id> [...]`, with `<operation>` one of `write`, `read`, `resume`.
  - `write <repo_path> <id> <questions_json_file>`
  - `read <repo_path> <id>`
  - `resume <repo_path> <id> [--answers <json_file>]`
- **Entrypoints** (node): `blocking-questions-write`, `blocking-questions-read`, `blocking-questions-resume`, all `context: 'repo'`. Native argv after the entrypoint is `<repo_path> <id> [...]` (the dispatcher consumes `<repo_path>`).
- **Dispatch:** `--native-only --needs=global-config,gitconfig,gh HOME`, and `--path-arg=N:ro` for the JSON file only when one is passed (`3` for `write`, `4` for `resume`, counting the repo path).
- **Migration status:** one `"native"` entry per entrypoint in `arcanum/_lib/migration-status.json`.
- **Output and exit codes:** passed through unchanged by the shim, as defined under "Input and output" in the issue.

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:6b3b27623d8ec11d099885662fa6296f0b04aaaa414933a1a46b581fff46d82a`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Add the shim
Add `arcanum/_lib/blocking_questions.sh`, modelled on `issue_body_push.sh`: header comment, argument check with a usage message (exit `1`, also for an unknown operation), and `engine_dispatch --native-only` to the matching entrypoint. No shell twin. Register the three entrypoints as `"native"`.

Relies on: [where the question is written](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#where-the-question-is-written)

## Files to Change
- `arcanum/_lib/blocking_questions.sh` — new shim (executable).
- `arcanum/_lib/migration-status.json` — three `"native"` entries.

## Notes
- No migration: nothing per-repo changes.
