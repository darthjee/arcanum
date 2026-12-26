**Spec hub:** [docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)

## Description

A re-queued or partly processed id should continue from its current phase. The phase comes from the Issue entity/state abstraction, which belongs to a separate epic: #1056.

This issue implements part of the spec for #1018. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [autonomous-flow.md#resume-from-phase](docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#resume-from-phase), [blocker-handling.md#how-re-queuing-resumes](docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#how-re-queuing-resumes)

## Problem

`auto-fix-all` starts every newly queued or re-queued id at enhance, so an already enhanced or refined issue is rewritten again.

## Expected Behavior

- Ask the Issue entity for the phase and start there (enhance, discuss, plan, implement or monitor), on the existing `issue-<id>` branch and PR. Never read labels directly.
- Carry the `**Implements:**` links above to the hub sections this issue implements.

### Acceptance criteria

- Each state in the spec's table starts at its listed phase.
- `core/spec` covers the phase-to-step mapping.
- Answered blocking questions are moved to `## Autonomous decisions` whatever phase the id resumes at, and unanswered ones are flagged again.

## Solution

### Phase-to-step mapping

A native-only command in `core/lib`, behind a `--native-only` shim, asks the Issue entity for the phase and prints the step to start at (`enhance`, `discuss`, `plan`, `implement` or `monitor`). `auto-fix-all/steps/run_stages.md` runs it and follows the answer:

| Start step | Stages run |
| --- | --- |
| `enhance` | `auto-enhance-issue`, `auto-discuss-issue`, pipeline |
| `discuss` | `auto-discuss-issue`, pipeline |
| `plan`, `implement`, `monitor` | pipeline only |

The last three need no separate entry points: `process_one_issue.md` already skips work that is done (branch reuse, existing plan, existing PR). `REFRESH_ISSUE=true` is still passed, except on the in-progress skip.

### Order in `run_stages.md`

1. In-progress skip, unchanged. It is based on the PR, so a merged or closed PR still reaches the monitor.
2. Dirty tree check, unchanged.
3. "Reimplement" answer, unchanged.
4. Ask for the phase (after any branch discard, so a closed PR no longer counts).
5. For `plan`, `implement` and `monitor`, resume the blocking questions (below).
6. Run the stages from the start step.

### Blocking questions on later phases

Today only the enhance and discuss stages move answered questions out of `## Blocking questions`. When they are skipped, the coordinator does it: it runs `blocking_questions.sh resume`, taking answers from the `Answer:` line or a trusted comment, as `auto-enhance-issue` does. Unanswered questions are written back with their `stage` and `pr`, and the id is flagged with the existing procedure.

### Edge cases

- **Phase query fails or returns an unknown value:** print a warning and start at enhance, which is today's behaviour. It never blocks the queue.
- **Several stage labels, or an open PR with stale labels:** resolved by the Issue entity (furthest stage wins, open PR wins), not by this pipeline.
- **"Reimplement":** the fresh branch has no plan, so the pipeline plans again. The enhanced and refined body is kept.
- **Plan older than the spec:** the existing `spec-blocked` preflight handles it.
- **Epic and blocked ids:** still rejected before the phase is asked.

## Benefits

Resuming later saves up to two agent spawns per id and leaves already agreed issue bodies alone.

## Backward compatibility

A new or `Idea` issue behaves as today. An id that is already enhanced or further is no longer enhanced or discussed again; this is the intended change. `/auto-resolve-issue`, the interactive skills, the two autonomous skills, queue files and config keys are unchanged.

## Testing

- `core/spec` covers every row of the spec's table, plus the query failure and unknown-phase fallbacks.
- The `run_stages.md` changes are reviewed with `skill-reviewer` and checked by hand: a new id, a `Refined` id, a re-queued `dispatch-blocked` id with an answer, and one without.

## Performance and security

A hand-set stage label now skips stages; only collaborators can set labels. Blocking-question answers keep the trusted-input rules.

## Migration

None: no config or file shape changes.

## Ownership

No new root folder. `node` owns the `core/lib` command and its specs, `scripter` the shim, `skill-writer` the skill markdown, and `architect` the docs.

## Dependencies

Blocked by #1031 (done) and by the Issue entity/state epic, #1056.

## Autonomous decisions

- **Phase source:** wait for the Issue entity and create its epic as #1056 (chosen by the owner).
- **Scope:** choose the start step and resume blocking questions; the entity, label changes and the autonomous skills are out of scope.
- **Mapping location:** a `core/lib` command rather than skill markdown, so `core/spec` can cover it.
- **Later phases:** reuse the pipeline's existing skips instead of new entry points (assumption: smallest scope).
- **Blocking questions on later phases:** resumed by the coordinator, as the spec requires on every resume.
- **Query failure:** start at enhance (assumption: keeps today's behaviour).
- **In-progress skip:** kept, since the spec's table does not cover merged or closed PRs (assumption: backward compatible).
- **Context clearing:** unchanged, between ids only.
- **Script-driven interaction:** not applicable; nothing prompts the user.
