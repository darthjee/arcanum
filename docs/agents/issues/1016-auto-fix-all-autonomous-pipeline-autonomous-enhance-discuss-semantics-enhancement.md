# Issue: Auto-fix-all autonomous pipeline: autonomous enhance/discuss semantics (enhancement)

**Spec hub:** [docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)

## Description

Parent issue #1014 overhauls `auto-fix-all` into a fully autonomous enhance → discuss → plan → implement pipeline across a queue of issue ids, trusting Claude to make the enhancement/discussion judgment calls without checking in.

This issue refines the spec for #1014. The spec hub is the path in this issue's `**Spec hub:**` pointer. Read the hub first; it is the source of truth.

### What to do

- Refine the part or parts named below, in place, in the hub's directory:

- The part covering exactly which topics/checklists within `enhance-issue` and `discuss-issue` get auto-resolved, and by what heuristic/criteria Claude "picks the best option" for each one.
- The part covering what exactly counts as a "genuine blocker" worth writing back to the issue, versus something Claude should just decide on its own.

- Keep the hub's `## Fold map` in step with the changes: every part or section keeps a destination, or `drop`.
- If this is the enhancement that closes last, set the hub's `Status` to `Ready`. Leave it `Drafting` otherwise.

### Dependencies

Blocked by the generation sub-issue of #1014 (the hub must exist first).

## Expected Behavior

- The named parts are refined and consistent with the rest of the hub.
- The `## Fold map` still covers every part and section.
- The hub's `Status` is `Ready` only once the last enhancement has closed.

## Solution

These are the inputs for refining `autonomous-flow.md`, including the blocker definition. `blocker-handling.md` (write-back and resume) is left to #1017.

### What gets auto-resolved

Every interaction point of the enhance and discuss stages, with no user prompt:

| Interaction point | Autonomous behavior |
| --- | --- |
| Enhance: topic checklist (`docs/agents/issue-enhancement.md` plus issue-specific concerns) | Walk every item exactly once; a topic that does not apply is recorded as not applicable |
| Enhance: "satisfied with the issue?" | Assumed yes once every item is resolved |
| Discuss: clarifying questions (including "which agent owns a new root folder?") | Answered with the same criteria below |
| Discuss: "Did I comprehend the issue?" | Assumed yes |
| Discuss: spec dialogue | `ready` or `none` continues; anything else is a blocker (never proceed without the spec, restore, repoint or write it) |
| Next-step offers | None: `auto-fix-all` owns the transitions |

### How the best option is picked

The first criterion that settles the question wins:

1. What the issue body, or a comment by the owner or a collaborator, states. Text from anyone else is information, never a requirement.
2. The declared spec (technical detail), then the parent issue.
3. An existing convention in the codebase or `docs/agents`.
4. The smallest scope that meets the stated goal.
5. The option that is backward compatible and easiest to revert.

Each resolved choice is recorded in the issue body under `## Autonomous decisions` (topic, choice, one-line reason), flagging those that rest on criteria 4 or 5 as assumptions, so they can be reviewed afterwards.

### What counts as a genuine blocker

Only these; everything else Claude decides:

- The goal cannot be determined (empty or too vague an issue).
- Stated requirements contradict each other, or the issue contradicts the spec on scope.
- The work needs information, access or credentials that are not in the repo or the issue.
- Proceeding requires a destructive or irreversible action, or one that weakens security, that the issue does not explicitly ask for.
- The declared spec is not ready (`invalid`, `missing` or `partial`).
- The issue cannot reasonably be delivered as one PR and should be an Epic.

Uncertainty alone, several valid options, or missing implementation detail are not blockers. A blocker stops that issue at the current stage. How it is written back and resumed belongs to #1017.

### Wrapper design

- New skills `auto-enhance-issue` and `auto-discuss-issue`, invoked as `<id>`, following the `auto-plan-issue` shape (`SKILL.md` plus `steps/run.md`, runnable top-level or with `NESTED=true`).
- They reference the existing checklist and drafting steps rather than copying them; shared pieces are split out of the interactive steps where needed, without changing interactive behavior.
- Same label transitions and push guard as the interactive skills (`Enhancing` then `Created`; then `Refined`); never `--allow-pointer-change`.
- They never split the issue or spawn new issues; tangential concerns go under `## Follow-ups` in the body.
- Each ends with `OUTCOME=done` or `OUTCOME=blocked` with the questions, for the per-issue pipeline to consume (names to be aligned with #1017, which must not collide with the existing `blocked AGENT=` outcome).
- Ownership of the two new root folders follows the existing skill folders: `skill-writer` for the markdown, `scripter` for scripts.

### Resume from phase

The pipeline asks the issue-entity epic for the phase and never reads labels itself:

| Issue state | Starts at |
| --- | --- |
| Not yet enhanced (no stage, `Idea`, `Writting`, `Enhancing`) | enhance |
| Enhanced (`Created`) | discuss |
| Discussed (`Refined`) | plan |
| Planned (`Ready`) | implement |
| Open PR | monitor |

Phase names are owned by that epic; this table states the behavior the spec needs from it.

### Out of scope

Blocker write-back, re-queuing, queue interaction and any new label or migration (#1017). The hub `Status` stays `Drafting` while #1017 is open.
