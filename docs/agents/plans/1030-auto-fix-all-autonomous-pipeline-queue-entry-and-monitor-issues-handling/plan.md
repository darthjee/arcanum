# Plan: Auto-fix-all autonomous pipeline: queue entry and monitor-issues handling

Issue: [1030-auto-fix-all-autonomous-pipeline-queue-entry-and-monitor-issues-handling.md](../../issues/1030-auto-fix-all-autonomous-pipeline-queue-entry-and-monitor-issues-handling.md)

## Overview

Queue entry keeps `Created` and clears `Needs Input`. `monitor-issues` and `auto-rewrite-issue` leave queued, flagged and about-to-be-queued issues alone. Shell and native implementations change together.

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Agents involved

- [scripter](scripter.md)
- [node](node.md)
- [skill-writer](skill-writer.md)

## Shared contracts

### Queue entry (`push` and `save`), for every id actually written

Label mutations, in this order, each best-effort with the existing per-tag output lines:

1. add `enqueued`
2. remove `ready_for_work`
3. remove `needs_input`

`created` is no longer touched.

### Rewrite skip

- Blocking labels, checked in this order: `Enqueued` (`enqueued`), `Needs Input` (`needs_input`), `Ready for Work` (`ready_for_work`).
- Monitor log line, once per skipped issue, with the usual timestamp prefix: `Skipping rewrite of #<id>: <label>`, where `<label>` is the GitHub label name of the first match.
- It replaces the "pushing to rewrite queue" line and is only printed when the issue has `Created`.
- A skip is a successful dispatch.
