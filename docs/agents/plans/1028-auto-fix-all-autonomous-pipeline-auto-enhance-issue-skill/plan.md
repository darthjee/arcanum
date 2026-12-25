# Plan: Auto-fix-all autonomous pipeline: auto-enhance-issue skill

Issue: [1028-auto-fix-all-autonomous-pipeline-auto-enhance-issue-skill.md](../../issues/1028-auto-fix-all-autonomous-pipeline-auto-enhance-issue-skill.md)

## Overview
Add the `auto-enhance-issue` skill: an autonomous version of `enhance-issue` that resolves every topic by fixed rules and ends with `OUTCOME=done` or `OUTCOME=needs-input`. A new native command supplies the comments of trusted authors.

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Agents involved

- [node](node.md)
- [scripter](scripter.md)
- [skill-writer](skill-writer.md)

## Shared contracts

- **Entrypoint:** `trusted-comments` (native-only, `context: 'repo'`), class `core/lib/commands/shared/TrustedComments.js`, method `run`.
- **Shim:** `arcanum/_lib/trusted_comments.sh <repo_path> <id>`.
- **Stdout, exit 0:** one `COMMENT=<json>` line per trusted comment, oldest first, with `author` (login), `association` (`OWNER` or `COLLABORATOR`), `createdAt` (ISO 8601) and `body`; then `COMMENTS=<trusted count>` and `IGNORED=<excluded count>`. Ignored bodies are never printed.
- **Failure:** `arcanum: <message>` on stderr, exit 1, no `COMMENT=` lines.

## Coordinator tasks (architect)

After the agents finish:

- `README.md`: add the `auto-enhance-issue` row to the skill table.
- `docs/agents/architecture/skill-finish.md`: add it to the Scope table as `auto`.
- `.claude/agents/architect.md`: add it to the list of `auto-*` orchestration skills.
- `docs/agents/tag-mutations.md`: regenerate with `scripts/generate_tags_table.sh` (never edit by hand), after `steps/run.md` exists.
