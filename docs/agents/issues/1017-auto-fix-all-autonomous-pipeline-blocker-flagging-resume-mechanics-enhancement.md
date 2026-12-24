**Spec hub:** [docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)

## Context

Parent issue #1014 overhauls `auto-fix-all` into a fully autonomous enhance → discuss → plan → implement pipeline across a queue of issue ids. When a step genuinely cannot proceed without user input, the blocking question gets written onto the issue and the pipeline skips to the next queued id rather than halting.

This issue refines the spec for #1014. The spec hub is the path in this issue's `**Spec hub:**` pointer. Read the hub first; it is the source of truth.

## What to do

- Refine the part or parts named below, in place, in the hub's directory:

- The part covering where/how exactly a blocking question gets written onto the issue (comment vs. body section vs. a new label), including whether a new per-repo migration is needed to provision that label.
- The part covering how re-queuing an issue after the user answers resumes it, and how this interacts with existing `auto-fix-all` queue mechanics (`push-issue-to-queue`, `finish_on_empty_queue`, the blocked-by dependency gate).

- Keep the hub's `## Fold map` in step with the changes: every part or section keeps a destination, or `drop`.
- If this is the enhancement that closes last, set the hub's `Status` to `Ready`. Leave it `Drafting` otherwise.

## Acceptance criteria

- The named parts are refined and consistent with the rest of the hub.
- The `## Fold map` still covers every part and section.
- The hub's `Status` is `Ready` only once the last enhancement has closed.

## Dependencies

Blocked by the generation sub-issue of #1014 (the hub must exist first).

## Decisions

### Which stops are flagged and skipped

`auto-fix-all` never asks the user anything mid-queue. All of these write the question onto the issue, label it `Needs Input`, and move to the next id:

- A genuine blocker in the enhance or discuss stage (the list in `autonomous-flow.md`).
- A PR closed without merging (today: asks to reimplement or skip).
- A denied specialist dispatch, `blocked AGENT=` (today: asks to retry or skip).
- CI stuck or timed out, `ci-stuck` (today: asks to retry or skip). The PR stays open.

`spec-blocked` from the plan, fix or PR phase keeps its current behavior (never asks, changes no label). A declared spec that is not ready during enhance or discuss is flagged, as `autonomous-flow.md` lists it. `/auto-resolve-issue` run directly is unchanged and still asks.

### Label

- New label `Needs Input` (canonical tag `needs_input`, colour `d93f0b`). `Question` is not reused: it means a human asking the agent, and `monitor-issues` watches for it.
- It is a non-actionable pipeline tag: in `arcanum/_lib/tags.sh` and `core/lib/utils/issue/Tags.js`, not in `ACTIONABLE_TAGS`, and therefore never inherited by spawned issues.
- The autonomous enhance/discuss wrappers end with `OUTCOME=needs-input` (not `OUTCOME=blocked`, which would collide with `blocked AGENT=`). Update `autonomous-flow.md` to match.

### Where the question is written

- A `## Blocking questions` section in the issue body, with no extra comment. Each entry has the stage or cause, the question, the PR number when there is one, and an `Answer:` line.
- Writing it is a deterministic script: it inserts or replaces the section (never duplicates it) and preserves the `**Spec hub:**` pointer.
- A closed PR asks whether to reimplement or abandon; CI stuck or timed out names the checks and the matching config remedy; a denied dispatch names the agent and the action.
- If the write fails, the questions are printed in the run output and the id is still skipped.

### How re-queuing resumes

- The user answers in the section or in an owner/collaborator comment, then re-queues with `push-issue-to-queue`, `/auto-fix-all <ids>` or the `Ready for Work` label. Nothing is retried automatically: a flagged id has already left the queue.
- Queue entry (`push` and `save`) removes `Needs Input`.
- On resume the live issue body is re-read (a stale local issue file must not win over it). Answered questions move to `## Autonomous decisions` and the section is removed. Questions still unanswered are flagged again.
- The issue resumes from its current phase, on the existing `issue-<id>` branch and PR.
- Closed PR: the answer "reimplement" discards the rejected branch before starting over. The answer "abandon" needs no re-queue.

### Queue mechanics

- Queue entry must stop removing the `Created` label: it is a stage label, and removing it would send an enhanced issue back to enhance.
- A flagged id releases the working tree to the safe branch, is popped, then goes through the same `finish_on_empty_queue` and `clear_context` checks as a merged id. The final summary lists it as `needs input` with the reason (and PR URL if any).
- The "blocked by" gate and `blocked_policy` are unchanged. Dependents of a flagged issue fail at pop time (no cascade) and are re-queued after it.
- `monitor-issues` must not send an issue labelled `Enqueued` or `Needs Input` to the auto-rewrite queue, so the pipeline's body edits are not overwritten. Auto-enqueue behavior is unchanged.

### Migration

Needed: a `repo` migration that creates the `Needs Input` label only if missing, and a `local` migration that adds it to `.claude/state/init-claude-config.json` when that file exists, both under `arcanum/migrations/repos/next/` (numbered at implementation). Also add it to the default labels in `init-claude/scripts/lib/label_config.sh` and `core/lib/services/LabelConfig.js`.

### Testing

Unit tests under `core/spec` for the section writer, the tag and default-label tables (including shell parity), the queue-entry label changes and the rewrite-queue skip.

### Hub upkeep

This is the last enhancement to close (#1016 is closed): set the hub's `Status` to `Ready`. The `## Fold map` destinations stay as they are.
