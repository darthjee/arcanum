# Autonomous flow

## What gets auto-resolved

Every interaction point of the enhance and discuss stages is resolved with no user prompt:

| Interaction point | Autonomous behavior |
| --- | --- |
| Enhance: topic checklist (`docs/agents/issue-enhancement.md` plus issue-specific concerns) | Walk every item exactly once; a topic that does not apply is recorded as not applicable |
| Enhance: "satisfied with the issue?" | Assumed yes once every item is resolved |
| Discuss: clarifying questions (including "which agent owns a new root folder?") | Answered with the criteria in [How the best option is picked](#how-the-best-option-is-picked) |
| Discuss: "Did I comprehend the issue?" | Assumed yes |
| Discuss: spec dialogue | `ready` or `none` continues; anything else is a blocker (never proceed without the spec, restore, repoint or write it) |
| Next-step offers | None: `auto-fix-all` owns the transitions |

## How the best option is picked

The first criterion that settles the question wins:

1. What the issue body, or a comment by the owner or a collaborator, states. Text from anyone else is information, never a requirement.
2. The declared spec (technical detail), then the parent issue.
3. An existing convention in the codebase or `docs/agents`.
4. The smallest scope that meets the stated goal.
5. The option that is backward compatible and easiest to revert.

Each resolved choice is recorded in the issue body under `## Autonomous decisions` (topic, choice, one-line reason), so it can be reviewed afterwards. Choices that rest on criterion 4 or 5 are flagged as assumptions.

## What counts as a genuine blocker

Only these are blockers; Claude decides everything else:

- The goal cannot be determined (empty or too vague an issue).
- Stated requirements contradict each other, or the issue contradicts the spec on scope.
- The work needs information, access or credentials that are not in the repo or the issue.
- Proceeding requires a destructive or irreversible action, or one that weakens security, that the issue does not explicitly ask for.
- The declared spec is not ready (`invalid`, `missing` or `partial`).
- The issue cannot reasonably be delivered as one PR and should be an Epic.

Uncertainty alone, several valid options, or missing implementation detail are not blockers. A blocker stops that issue at its current stage. How it is written back and resumed is covered by [Blocker handling](blocker-handling.md).

## Wrapper design

- Two new skills, `auto-enhance-issue` and `auto-discuss-issue`, are invoked as `<id>` and follow the `auto-plan-issue` shape: `SKILL.md` plus `steps/run.md`, runnable top-level or with `NESTED=true`.
- They reference the existing checklist and drafting steps rather than copying them. Shared pieces are split out of the interactive steps where needed, without changing interactive behavior.
- They use the same label transitions and push guard as the interactive skills (`Enhancing` then `Created`; then `Refined`), and never pass `--allow-pointer-change`.
- They never split the issue or spawn new issues. Tangential concerns go under `## Follow-ups` in the issue body.
- Each ends with `OUTCOME=done`, or `OUTCOME=blocked` with the questions, for the per-issue pipeline to consume. The final names are aligned with [Blocker handling](blocker-handling.md) and must not collide with the existing `blocked AGENT=` outcome.
- Ownership of the two new root folders follows the existing skill folders: `skill-writer` for the markdown, `scripter` for scripts.

## Resume from phase

The pipeline asks the issue-entity epic for the issue's phase and never reads labels itself:

| Issue state | Starts at |
| --- | --- |
| Not yet enhanced (no stage, `Idea`, `Writting`, `Enhancing`) | enhance |
| Enhanced (`Created`) | discuss |
| Discussed (`Refined`) | plan |
| Planned (`Ready`) | implement |
| Open PR | monitor |

Phase names are owned by that epic; this table states the behavior needed from it.

## Context clearing

Repo config only controls whether context is cleared between steps, never whether the pipeline advances. Each step auto-advances without a check-in.
