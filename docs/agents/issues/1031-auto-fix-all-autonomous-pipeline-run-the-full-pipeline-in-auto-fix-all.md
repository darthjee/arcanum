**Spec hub:** [docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)

## Context

`auto-fix-all` starts at planning today and asks the user on several stops.

This issue implements part of the spec for #1018. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [autonomous-flow.md#wrapper-design](docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#wrapper-design), [autonomous-flow.md#context-clearing](docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#context-clearing), [blocker-handling.md#which-stops-are-flagged-and-skipped](docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#which-stops-are-flagged-and-skipped), [blocker-handling.md#queue-mechanics](docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#queue-mechanics)

## What to do

- Run `auto-enhance-issue`, `auto-discuss-issue`, plan and implement for each queued id, always auto-advancing; config only controls context clearing.
- Replace the closed-PR, blocked-dispatch and CI-stuck questions, and handle `OUTCOME=needs-input`, by writing the question, labelling `Needs Input`, releasing the working tree, popping the id and running the `finish_on_empty_queue` and `clear_context` checks.
- List flagged ids as `needs input` in the final summary. Handle the "reimplement" answer by discarding the rejected branch.
- Keep `/auto-resolve-issue` run directly unchanged, and `spec-blocked` in the plan, fix and PR phases as it is.

- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Acceptance criteria

- `auto-fix-all` never asks a question mid-queue.
- A `ci-stuck` flag leaves the PR open.
- Every id starts at enhance; resume from phase is a separate issue.

## Dependencies

Blocked by the label, section writer, `auto-enhance-issue`, `auto-discuss-issue` and queue handling issues.

## Scope

In scope: `auto-fix-all` (its `SKILL.md`, plus new step files under `auto-fix-all/steps/` so `SKILL.md` stays readable), one opt-in input on `auto-resolve-issue/steps/process_one_issue.md`, and the docs that become false because `auto-fix-all` no longer asks.

Out of scope: resume from phase, changes to the two autonomous skills, the `Needs Input` label, queue entry and `monitor-issues` (all done by earlier issues), new config keys, and folding the spec.

## Solution

### Stage orchestration

For each id, after the Epic and blockers checks, the `auto-fix-all` coordinator runs three separate `architect` spawns:

1. `auto-enhance-issue/steps/run.md` with `NESTED=true`.
2. `auto-discuss-issue/steps/run.md` with `NESTED=true`.
3. `process_one_issue.md`, as today.

The next spawn runs only on `OUTCOME=done`. The enhance and discuss stages are not added to `process_one_issue.md`, so `/auto-resolve-issue` is unaffected.

Each stage already starts with a fresh agent context, so `clear_context` keeps acting between ids only. A handoff between stages would restart at enhance.

### Re-entry while an id is in progress

A `pending` wakeup re-invokes the skill every few minutes, and must not rewrite or relabel an issue whose PR is being monitored. Skip the enhance and discuss stages, and go straight to `process_one_issue.md`, only when all of these hold:

- the current branch is `issue-<id>`;
- that branch has a PR, in any state (a merged or closed PR must still reach the monitor);
- `blocking_questions.sh read` reports `QUESTIONS=0`.

This is not resume from phase: every newly started or re-queued id still starts at enhance.

### Flagging an id

One shared procedure, used for every flagged stop:

1. `blocking_questions.sh write`.
2. Add the `needs_input` label.
3. Release the working tree (best effort, as in "Release before a skip").
4. Pop the id.
5. Run the `finish_on_empty_queue` and `clear_context` checks, as for a merged id.

A failed write prints the questions in the run output and the id is still skipped. A failed label call is noted in the summary. No other label is changed.

| Stop | `stage` | `pr` |
| --- | --- | --- |
| Enhance `needs-input` | from the `QUESTION=` line | from the line, if any |
| Discuss `needs-input` | from the `QUESTION=` line | from the line, if any |
| PR closed without merging | `pr-closed` | yes |
| `blocked AGENT=` | `dispatch-blocked` | if known |
| `ci-stuck` | `ci-stuck` | yes |

A stage agent whose dispatch is denied, or that ends without an `OUTCOME=` line, is flagged too, naming the stage. Each question written by the coordinator tells the user to write an answer under `Answer:` (for example `retry`) before re-queuing, because unanswered questions are flagged again.

`spec-blocked` from the plan, fix or PR phase is unchanged.

### The "reimplement" answer

Before the enhance stage, read the blocking questions. For a `pr-closed` entry whose answer (the `Answer:` line, or a comment from `trusted_comments.sh`) clearly says to reimplement, run `github.sh cleanup-branch` first, then start the stages.

Anything else never discards the branch: the normal stages run, an unanswered question is flagged again, and a PR that is still closed is flagged again by the monitor. If `cleanup-branch` refuses, stop the loop without popping the id, as today.

### Stale issue file on a reused branch

A flag raised during the PR phase leaves `issue-<id>` with a committed issue file, which `auto-new-issue` does not overwrite. When the stages ran for an id whose branch already exists, `auto-fix-all` tells `process_one_issue.md` to refresh that file from the live issue body and commit it. The input is off by default. An existing plan is kept.

### Dirty working tree

A dirty tracked working tree would make every queued id fail at enhance and be flagged one after another. Before starting the stages for an id, check tracked files; if dirty, stop the loop with a message, without popping or flagging. This does not apply to the in-progress skip above.

### Final summary

Flagged ids are listed as `needs input`, with the reason and the PR URL if any. As with merged ids today, the summary covers only what the current conversation context saw; after a `clear_context` handoff, the `Needs Input` label is the durable record.

## Edge cases

- Epic and blocked ids are still rejected before the enhance stage.
- A refused working-tree release after a flag is noted in the summary; the dirty-tree check then stops the loop before the next id.
- Interrupting a run before a PR exists restarts that id at enhance.

## Backward compatibility

`/auto-resolve-issue` run directly behaves and asks as before. `auto-fix-all` changes behavior on purpose: it rewrites issue bodies and labels, and no longer asks on a closed PR, blocked dispatch or stuck CI. Queue files and config keys are unchanged.

## Testing

The change is skill markdown that calls existing, already tested scripts, so no new unit tests are expected. Review it with `skill-reviewer`, and check by hand: a normal id, a `needs-input` id followed by the next one, a `pending` re-entry, a `ci-stuck` flag, and a re-queued "reimplement".

## Performance and security

Each id costs two more agent spawns. Only the body or a trusted comment can trigger the branch discard; the autonomous skills' trusted-input rules are unchanged.

## Migration

None: the label migrations ship with the label issue.

## Ownership

No new root folder. `skill-writer` owns the skill markdown, `architect` the docs.

## Autonomous decisions

- **Orchestration:** three coordinator spawns; stages are not added to `process_one_issue.md` (keeps `/auto-resolve-issue` unchanged).
- **Context clearing:** between ids only (assumption: smallest scope; stages already run in fresh agents).
- **Re-entry:** skip enhance and discuss only for an in-progress id with a PR and no blocking questions (assumption: smallest change that keeps `pending` polling safe).
- **Reimplement:** discard the branch only on a clear, trusted answer (assumption: easiest to revert).
- **Stale issue file:** opt-in refresh in `process_one_issue.md`; the plan is kept (required by the hub's re-queue rules).
- **Dirty working tree:** stop the loop instead of flagging each id (assumption: easiest to revert).
- **Flag procedure:** markdown steps over existing scripts, no new script (assumption: smallest scope).
- **Summary across context clears:** not persisted (assumption: smallest scope, same as merged ids today).
- **Testing:** no new unit tests (no new script logic).
- **Migration:** not applicable (no config or file shape change).
- **New root-level folder:** not applicable (none added).
