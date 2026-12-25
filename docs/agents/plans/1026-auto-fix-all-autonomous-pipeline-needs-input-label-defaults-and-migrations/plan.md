# Plan: Auto-fix-all autonomous pipeline: Needs Input label, defaults and migrations

Issue: [1026-auto-fix-all-autonomous-pipeline-needs-input-label-defaults-and-migrations.md](../../issues/1026-auto-fix-all-autonomous-pipeline-needs-input-label-defaults-and-migrations.md)

## Overview
Define the `Needs Input` label: add it to the shell and native tag tables and default label lists, and provision it in existing repos with two pending migrations. Nothing applies or removes the label yet.

Spec: [Spec: Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:6b3b27623d8ec11d099885662fa6296f0b04aaaa414933a1a46b581fff46d82a`
The spec wins on technical detail; the issue on scope.

## Agents involved

- [scripter](scripter.md)
- [node](node.md)

## Shared contracts

- GitHub label `Needs Input`, colour `d93f0b` (same as `Automated`, on purpose).
- Canonical tag `needs_input`. Not in `ACTIONABLE_TAGS`.
- Default pair `Needs Input:d93f0b`, appended after `Spec Fold:a5e3e9` in both `DEFAULT_LABEL_PAIRS`, giving 29 entries.
- Migrations: `arcanum/migrations/repos/next/001.sh` (`repo`, live GitHub label) and `arcanum/migrations/repos/next/002.sh` (`local`, `.claude/state/init-claude-config.json`), both `skippable`, silent and idempotent.
- `001.sh run` output: `Created 'Needs Input' label on <owner/repo>.` or `'Needs Input' label already present on <owner/repo>.`
- `002.sh run` output: `No .claude/state/init-claude-config.json; skipping.`, `'Needs Input' already present in .claude/state/init-claude-config.json.` or `Added 'Needs Input:d93f0b' to .claude/state/init-claude-config.json.`
- Docs (architect): add the row `needs_input` | `Needs Input` to the tag table in `docs/agents/architecture/issue-tags.md`, and name `arcanum/migrations/repos/next/001.sh` and `arcanum/migrations/repos/next/002.sh` there, each as a full path.
