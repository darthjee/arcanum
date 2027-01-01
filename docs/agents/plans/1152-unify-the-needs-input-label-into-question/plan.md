# Plan: Unify the "Needs Input" label into "Question"

Issue: [1152-unify-the-needs-input-label-into-question.md](../../issues/1152-unify-the-needs-input-label-into-question.md)

## Overview
Replace the `needs_input` tag (`Needs Input`) with `question` (`Question`) in the bash and Node code, skills and docs, and ship two `next/` migrations that move existing repos and checkouts over. Label sync ignores a leftover `Needs Input` config entry.

## Agents involved

- [scripter](scripter.md)
- [node](node.md)
- [skill-writer](skill-writer.md)
- [architect](architect.md)

## Shared contracts

- The `needs_input` tag is removed outright, with no alias. `question` maps to `Question`, color `5319e7`.
- Rewrite blocking tags, in order: `enqueued`, `question`, `ready_for_work`.
- Queue entry removes `ready_for_work` then `question`. The messages are the existing ones with `'question'` in place of `'needs_input'`.
- `monitor-issues` log for the log-only tag, identical in shell and native: `Issue #<id> has actionable tag 'question' — blocked on an unanswered question`.
- Default label pairs: drop `Needs Input:d93f0b` (29 becomes 28; `Question:5319e7` is already there).
- Label sync drops any config entry named `needs input` (case-insensitive) before printing the table and syncing, silently, in shell and native. The config file is not rewritten for it.
- Migration `arcanum/migrations/repos/next/001.sh`: `applies_to: repo`, `skippable: false`. Migration `next/002.sh`: `applies_to: local`, `skippable: true`. The specs for both are written by `node` against the scripts `scripter` writes.
