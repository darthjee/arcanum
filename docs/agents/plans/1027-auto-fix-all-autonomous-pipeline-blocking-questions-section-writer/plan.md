# Plan: Auto-fix-all autonomous pipeline: blocking-questions section writer

Issue: [1027-auto-fix-all-autonomous-pipeline-blocking-questions-section-writer.md](../issues/1027-auto-fix-all-autonomous-pipeline-blocking-questions-section-writer.md)

## Overview
A native-only command that writes, reads and resumes the `## Blocking questions` section of a live GitHub issue body, pushed through the existing pointer guard, plus its shim. The section format, input and output, and edge cases are defined in the issue.

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:6b3b27623d8ec11d099885662fa6296f0b04aaaa414933a1a46b581fff46d82a`
The spec wins on technical detail; the issue on scope.

## Agents involved

- [node](node.md)
- [scripter](scripter.md)

## Shared contracts

- **Shim** (scripter): `arcanum/_lib/blocking_questions.sh <operation> <repo_path> <id> [...]`, with `<operation>` one of `write`, `read`, `resume`.
  - `write <repo_path> <id> <questions_json_file>`
  - `read <repo_path> <id>`
  - `resume <repo_path> <id> [--answers <json_file>]`
- **Entrypoints** (node): `blocking-questions-write`, `blocking-questions-read`, `blocking-questions-resume`, all `context: 'repo'`. Native argv after the entrypoint is `<repo_path> <id> [...]` (the dispatcher consumes `<repo_path>`).
- **Dispatch:** `--native-only --needs=global-config,gitconfig,gh HOME`, and `--path-arg=N:ro` for the JSON file only when one is passed (`3` for `write`, `4` for `resume`, counting the repo path).
- **Migration status:** one `"native"` entry per entrypoint in `arcanum/_lib/migration-status.json`.
- **Output and exit codes:** passed through unchanged by the shim, as defined under "Input and output" in the issue.
