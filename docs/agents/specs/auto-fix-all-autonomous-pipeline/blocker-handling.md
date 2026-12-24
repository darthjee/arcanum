# Blocker handling

## Which stops are flagged and skipped

`auto-fix-all` never asks the user anything mid-queue. All of these write the question onto the issue, label it `Needs Input`, and move to the next id:

| Stop | Today | Question written |
| --- | --- | --- |
| A [genuine blocker](autonomous-flow.md#what-counts-as-a-genuine-blocker) in the enhance or discuss stage | (new stages) | The blocking question itself |
| A PR closed without merging | Asks to reimplement or skip | Whether to reimplement or abandon |
| A denied specialist dispatch, `blocked AGENT=` | Asks to retry or skip | Names the agent and the action |
| CI stuck or timed out, `ci-stuck` | Asks to retry or skip | Names the checks and the matching config remedy |

On a `ci-stuck` flag the PR stays open.

Not affected:

- `spec-blocked` from the plan, fix or PR phase keeps its current behavior: it never asks and changes no label. A declared spec that is not ready during enhance or discuss, however, is flagged, as a genuine blocker.
- `/auto-resolve-issue` run directly is unchanged and still asks.

## Label

- A new label `Needs Input`, with canonical tag `needs_input` and colour `d93f0b`. `Question` is not reused: it means a human asking the agent, and `monitor-issues` watches for it.
- It is a non-actionable pipeline tag: it goes in `arcanum/_lib/tags.sh` and `core/lib/utils/issue/Tags.js`, not in `ACTIONABLE_TAGS`, and is therefore never inherited by spawned issues.
- The autonomous enhance and discuss wrappers end with `OUTCOME=needs-input`. `OUTCOME=blocked` is not used, since it would collide with `blocked AGENT=`.

## Where the question is written

- A `## Blocking questions` section in the issue body, with no extra comment. Each entry has:
  - the stage or cause;
  - the question;
  - the PR number, when there is one;
  - an `Answer:` line.
- A deterministic script writes it: it inserts or replaces the section (never duplicates it) and preserves the `**Spec hub:**` pointer.
- If the write fails, the questions are printed in the run output and the id is still skipped.

## How re-queuing resumes

- The user answers in the section or in an owner or collaborator comment, then re-queues with `push-issue-to-queue`, `/auto-fix-all <ids>` or the `Ready for Work` label. Nothing is retried automatically: a flagged id has already left the queue.
- Queue entry (`push` and `save`) removes `Needs Input`.
- On resume the live issue body is re-read: a stale local issue file must not win over it. Answered questions move to `## Autonomous decisions` and the section is removed. Questions still unanswered are flagged again.
- The issue [resumes from its current phase](autonomous-flow.md#resume-from-phase), on the existing `issue-<id>` branch and PR.
- Closed PR: the answer "reimplement" discards the rejected branch before starting over. The answer "abandon" needs no re-queue.

## Queue mechanics

- Queue entry must stop removing the `Created` label. It is a stage label, and removing it would send an enhanced issue back to enhance.
- A flagged id releases the working tree to the safe branch, is popped, and then goes through the same `finish_on_empty_queue` and `clear_context` checks as a merged id. The final summary lists it as `needs input` with the reason (and the PR URL, if any).
- The "blocked by" gate and `blocked_policy` are unchanged. Dependents of a flagged issue fail at pop time (no cascade) and are re-queued after it.
- `monitor-issues` must not send an issue labelled `Enqueued` or `Needs Input` to the auto-rewrite queue, so that the pipeline's body edits are not overwritten. Auto-enqueue behavior is unchanged.

## Migration

Existing projects need both of these pending migrations, under `arcanum/migrations/repos/next/` and numbered at implementation:

- a `repo` migration that creates the `Needs Input` label only if it is missing;
- a `local` migration that adds the label to `.claude/state/init-claude-config.json`, when that file exists.

The label is also added to the default labels in `init-claude/scripts/lib/label_config.sh` and `core/lib/services/LabelConfig.js`.

See [Referencing pending migrations](../../architecture/per-repo-migrations.md) for how to cite them once numbered.

## Testing

Unit tests under `core/spec` cover:

- the section writer;
- the tag and default-label tables, including shell parity;
- the label changes at queue entry;
- the rewrite-queue skip.
