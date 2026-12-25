# Auto-fix-all autonomous pipeline: queue entry and monitor-issues handling

**Spec hub:** [docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)

## Description

Queue entry and the monitor must not undo the pipeline's stage labels or body edits.

This issue implements part of the spec for #1018. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [blocker-handling.md#queue-mechanics](docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#queue-mechanics), [blocker-handling.md#how-re-queuing-resumes](docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#how-re-queuing-resumes), [blocker-handling.md#testing](docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#testing)

## Problem

Queue entry removes `Created`, which is a stage label: a queued, enhanced issue would be sent back to enhance. `monitor-issues` sends any `Created` issue to the auto-rewrite queue, so a rewrite can overwrite the body edits the pipeline makes on a queued or flagged issue.

## Expected Behavior

Queue entry keeps the stage label and clears `Needs Input`, and no queued, flagged or about-to-be-queued issue is auto-rewritten.

## Solution

### Queue entry (`push` and `save`)

- Stop removing `Created`.
- Remove `Needs Input`, only from the ids actually written to the queue (an id refused by `blocked_policy` keeps it).
- Keep adding `Enqueued` and removing `Ready for Work`. Label mutations stay best-effort.
- Change both implementations: `_mark_enqueued` (`auto-fix-all/scripts/queue_common.sh`) and `IssueTagger#markEnqueued` (`core/lib/utils/issue/IssueTagger.js`).

### `monitor-issues`

- Do not send an issue to the auto-rewrite queue when it is labelled `Enqueued`, `Needs Input` or `Ready for Work`.
- Only the `created` dispatch is skipped. `question` and `ready_for_work` dispatch as before, so auto-enqueue behaviour is unchanged.
- A skip counts as a successful dispatch: `updated_at` and `tags` are recorded.
- Log the skip as `Skipping rewrite of #<id>: <label>` (one line, naming the first matching label in the order `Enqueued`, `Needs Input`, `Ready for Work`), identically in shell (`monitor_issues_shell.sh`) and native (`MonitorIssuesMonitorIssues.js`).

### `auto-rewrite-issue`

- An id can already be in the rewrite queue when it gets enqueued. Before rewriting a popped id, `steps/run.md` fetches its labels with its body and skips it when it is labelled `Enqueued`, `Needs Input` or `Ready for Work`: no body push, no tag removal, no re-push.
- The closing report names skipped ids in the summary and gives them no `Next:` line. A run where every popped id was skipped is a `success`.

### Unchanged

- The "blocked by" gate and `blocked_policy`.

### Documentation

- Update the parts of `docs/agents/architecture/issue-tags.md`, and any code comments, that describe the old queue-entry and rewrite-dispatch behaviour. Folding the rest of the spec stays with #1019.

## Decisions

- **Additions to the hub:** the `Ready for Work` skip and the `auto-rewrite-issue` re-check go beyond [blocker-handling.md#queue-mechanics](docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#queue-mechanics) without contradicting it. Now that queue entry keeps `Created`, both paths would otherwise let a rewrite overwrite the body of a queued issue and remove `Created`.
- **`Enqueued` is never removed**, so an issue that was queued once is never auto-rewritten again. This is accepted.
- **Migration:** none. The `Needs Input` label migrations (`arcanum/migrations/repos/next/001.sh`, `arcanum/migrations/repos/next/002.sh`) already exist.
- **Performance and security:** no new concern. The only extra read is the label fetch in `auto-rewrite-issue`.

## Acceptance criteria

- Shell and native implementations agree.
- `core/spec` covers:
  - queue entry keeping `Created` and removing `Needs Input`;
  - the rewrite-queue skip for each of the three labels, with the other dispatches still running.

## Dependencies

The `Needs Input` label issue (#1026) is merged, so this issue is unblocked.
