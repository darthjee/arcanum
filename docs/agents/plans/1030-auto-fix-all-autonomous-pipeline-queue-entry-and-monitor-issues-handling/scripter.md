# Scripter Plan: Auto-fix-all autonomous pipeline: queue entry and monitor-issues handling

Main plan: [plan.md](plan.md)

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

The stdout must stay byte-identical to the native implementation (parity specs in `core/spec/bin`).

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Queue entry labels

In `_mark_enqueued`, drop the `created` removal and add a `needs_input` removal after `ready_for_work`, with the same `Warning:` fallback. Update the function comment.

Relies on: [blocker-handling.md#queue-mechanics](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#queue-mechanics)

### Step 2 — Rewrite skip in the monitor

In the `created)` case of `_poll_once`, use `has_tag "$LABELS"` to check the three blocking tags in order. On a match, log the skip and leave `ISSUE_DISPATCH_FAILED` unchanged; otherwise push as today. The other cases stay as they are. Update the dispatch comment above the loop.

Relies on: [blocker-handling.md#queue-mechanics](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#queue-mechanics)

## Files to Change

- `auto-fix-all/scripts/queue_common.sh` — queue-entry label changes.
- `monitor-issues/scripts/monitor_issues_shell.sh` — rewrite skip.

## Notes

- `needs_input` is already in `arcanum/_lib/tags.sh` (#1026).
