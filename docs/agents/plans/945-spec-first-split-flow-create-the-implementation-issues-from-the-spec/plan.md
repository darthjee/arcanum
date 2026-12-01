# Plan: Spec-first split flow: create the implementation issues from the spec

Issue: [945-spec-first-split-flow-create-the-implementation-issues-from-the-spec.md](../../issues/945-spec-first-split-flow-create-the-implementation-issues-from-the-spec.md)

## Overview
The manual split phase of #945 is complete (13 implementation issues pushed, pointers and checklists verified, "blocked by" links set, all blocking #946). The only remaining work is the issue's own "Status PR": a docs-only change that moves the spec to `Implementing` and fixes the `spec_fold_check` Status defect in the same PR. This PR closes #945.

## Context
- `flows.md` ("Pipeline-spec status") defines the lifecycle `Ready` -> `Implementing` -> fold, and says the implementation-split issue sets `Implementing`. `reentrancy.md` (line ~93) restates that this issue's own docs PR sets the hub `Status` and the `docs/agents/specs.md` Status column together.
- Spec defect (issue "Status PR" section): `fold.md` (the `spec_fold_check` preflight Status row) and `testing.md` (its matching test row) require the hub's `Status` to be `Ready` at fold time. Since this PR moves the hub to `Implementing` before the fold, the preflight would always refuse. Both must require `Implementing` instead.
- The `Ready` checks in `reentrancy.md` (line 81, readiness gate) and `resolver.md` (line 28) gate the split, not the fold, and must stay unchanged.
- The fix lands here rather than in a new enhancement issue (which would move the hub back to `Drafting`), and must land before item 11 (`spec_fold_check`) is implemented.

## Implementation Steps

### Step 1 — Move the spec to `Implementing`
- In `docs/agents/specs/spec-first-split-flow/specs.md` line 3, change `- **Status:** Ready` to `- **Status:** Implementing`.
- In `docs/agents/specs.md` line ~39 (the "Spec-first split flow" row of `## Active specs`), change the last column from `Ready` to `Implementing`.

Both edits go in the same PR, per `flows.md`.

### Step 2 — Fix the `spec_fold_check` Status requirement
- In `docs/agents/specs/spec-first-split-flow/fold.md` line 42 (the `Status` row of the preflight table), change "The hub's `Status` is not `Ready`." to "The hub's `Status` is not `Implementing`."
- In `docs/agents/specs/spec-first-split-flow/testing.md` line 74, change the edge-case row "The hub's `Status` is not `Ready`" to "The hub's `Status` is not `Implementing`"; the rest of the row (Refused, fold.md link, `spec_fold_check` spec) stays as is.
- Do not touch `reentrancy.md` or `resolver.md`.

## Files to Change
- `docs/agents/specs/spec-first-split-flow/specs.md` — hub `Status` `Ready` -> `Implementing`.
- `docs/agents/specs.md` — Status column of the spec's row `Ready` -> `Implementing`.
- `docs/agents/specs/spec-first-split-flow/fold.md` — `spec_fold_check` Status row requires `Implementing`.
- `docs/agents/specs/spec-first-split-flow/testing.md` — matching test row requires `Implementing`.

## Notes
- Docs-only, all within `docs/agents/` (architect scope); no specialist agent, script, or skill change is involved, so no CI job beyond the default runs is affected.
- After editing, `grep -n "Ready" docs/agents/specs/spec-first-split-flow/*.md` should list only `flows.md` (lifecycle definition), `reentrancy.md:81`, and `resolver.md:28`.
- The PR body should say `Closes #945`; the issue's acceptance criterion "The status PR has merged" is satisfied when it merges.
