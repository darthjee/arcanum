# Plan: Auto-fix-all autonomous pipeline: autonomous enhance/discuss semantics (enhancement)

Issue: [1016-auto-fix-all-autonomous-pipeline-autonomous-enhance-discuss-semantics-enhancement.md](../../issues/1016-auto-fix-all-autonomous-pipeline-autonomous-enhance-discuss-semantics-enhancement.md)

## Overview
Refine the pipeline spec's autonomous flow part with the decisions recorded in the issue. Documentation only: no skill, script or code changes.

## Context
#1014 makes `auto-fix-all` run enhance, discuss, plan and implement unattended. The spec's `autonomous-flow.md` still holds only open questions.

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:b4bf62a6432b2d0c0bc4b66f52ee207b91059369844d017ccc19a5f15cc82eeb`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Rewrite the autonomous flow part
In `autonomous-flow.md`, replace the "to be refined" note and the open questions with settled sections, one `##` each, taken from the issue's Solution: what gets auto-resolved, how the best option is picked (ordered criteria and the `## Autonomous decisions` record), what counts as a genuine blocker, wrapper design, resume from phase. Add a short section on context clearing from #1014: repo config only controls whether context is cleared, never whether the pipeline advances. Leave no open question behind.
Relies on: [autonomous-flow.md](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md), [specs.md § Scope](../../specs/auto-fix-all-autonomous-pipeline/specs.md#scope)

### Step 2 — Keep the hub consistent
Check that the Fold map still covers every part and section (the whole-part row for `autonomous-flow.md` should need no change) and that the hub's Scope matches the refined part. Keep `Status` as `Drafting`, and leave the row in `docs/agents/specs.md` as is, because #1017 is still open.
Relies on: [specs.md § Fold map](../../specs/auto-fix-all-autonomous-pipeline/specs.md#fold-map)

## Files to Change
- `docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md` — settled decisions replace the open questions
- `docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md` — only if Scope or the Fold map needs to follow

## Notes
- Do not edit `blocker-handling.md`: write-back, re-queuing and queue interaction belong to #1017.
- Outcome names for the wrappers are to be aligned with #1017 and must not collide with `blocked AGENT=`.
- Phase names belong to the separate issue-entity epic; the spec states behavior only.
