# Skill-writer Plan: Auto-fix-all autonomous pipeline: queue entry and monitor-issues handling

Main plan: [plan.md](plan.md)

## Shared contracts

- Blocking labels: `Enqueued`, `Needs Input`, `Ready for Work`.
- Queue entry adds `Enqueued` and removes `Ready for Work` and `Needs Input`; it no longer removes `Created`.
- `monitor-issues` does not push an issue with a blocking label to the rewrite queue.

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Re-check labels before rewriting

In `auto-rewrite-issue/steps/run.md` Step 2, fetch with `gh issue view <id> --json body,labels`. When a blocking label is present, record the id as **skipped** and go to the next one: no push, no tag removal, no re-push. In Step 3, name skipped ids in the summary, give them no `--next`, and report `success` when every popped id was skipped. A run with no rewrite and at least one real failure stays `failed`.

### Step 2 — Update the docs

In `docs/agents/architecture/issue-tags.md`, correct the queue-entry labels and describe the rewrite skip. In `docs/agents/architecture/skill-finish.md`, update the `auto-rewrite-issue` report rule for skipped ids. Do not fold the rest of the spec (#1019).

Relies on: [blocker-handling.md#queue-mechanics](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#queue-mechanics)

## Files to Change

- `auto-rewrite-issue/steps/run.md` — label re-check and report rule.
- `docs/agents/architecture/issue-tags.md` — new behaviour.
- `docs/agents/architecture/skill-finish.md` — report rule.
