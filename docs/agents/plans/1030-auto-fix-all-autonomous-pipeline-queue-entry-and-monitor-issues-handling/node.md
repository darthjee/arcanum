# Node Plan: Auto-fix-all autonomous pipeline: queue entry and monitor-issues handling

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

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Queue entry labels

In `IssueTagger#markEnqueued`, replace the `created` removal with a `needs_input` removal. Update the doc comments there and in `AutoFixAllQueue`.

Update `IssueTaggerMarkEnqueued_spec.js`, `AutoFixAllQueueSave_spec.js`, `AutoFixAllQueuePush_spec.js` where affected, and the `push`/`save` parity specs (their `tagLines` expect the `created` line). Cover: `Created` is kept, `Needs Input` is removed, and an id refused by `blocked_policy` keeps `Needs Input`.

Relies on: [blocker-handling.md#queue-mechanics](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#queue-mechanics)

### Step 2 — Rewrite skip in the monitor

In `MonitorIssuesMonitorIssues`, give `_dispatch` what it needs to see the issue's tags and skip the `created` push on a blocking tag, returning success. Update the class doc comment.

In `MonitorIssuesMonitorIssuesDispatch_spec.js`, the case dispatching `question`, `created` and `ready_for_work` together now expects the skip. Cover each of the three labels, with the other dispatches still running and state recorded. Add a shell-vs-native skip case to the monitor parity spec.

Relies on: [blocker-handling.md#queue-mechanics](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#queue-mechanics)

## Files to Change

- `core/lib/utils/issue/IssueTagger.js` — queue-entry label changes.
- `core/lib/commands/auto-fix-all/AutoFixAllQueue.js` — doc comment.
- `core/lib/commands/monitor-issues/MonitorIssuesMonitorIssues.js` — rewrite skip.
- `core/spec/lib/utils/issue/IssueTaggerMarkEnqueued_spec.js`, `core/spec/lib/commands/auto-fix-all/` — queue-entry coverage.
- `core/spec/bin/autoFixAllQueueParity/push_spec.js`, `save_spec.js` — expected output.
- `core/spec/lib/commands/monitor-issues/MonitorIssuesMonitorIssuesDispatch_spec.js`, `core/spec/bin/monitorIssuesMonitorIssuesParity/monitor_issues_spec.js` — skip coverage.

## CI Checks

- `core`: `yarn test` (CI job: `test`)
- `core`: `yarn lint` (CI job: `checks`)

## Notes

- The parity specs need the scripter's shell changes to pass.
