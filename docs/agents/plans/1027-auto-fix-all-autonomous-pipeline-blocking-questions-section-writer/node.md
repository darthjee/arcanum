# Node Plan: Auto-fix-all autonomous pipeline: blocking-questions section writer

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

## Steps

- [01 — Section parsing and rendering](node/01-section-parsing.md)
- [02 — Single-fetch guarded transform](node/02-guarded-transform.md)
- [03 — The three operations](node/03-command.md)

The routing spec in step 03 needs the scripter's shim in place.

## CI Checks
- `core/`: `make core-check` (CI job: core tests)
- `core/`: `docker compose -f core/docker-compose.yml run --rm core yarn duplication` (or `make core-report`)

## Notes
- Do not wire the command into any skill, label or queue behavior.
- No test calls GitHub.
