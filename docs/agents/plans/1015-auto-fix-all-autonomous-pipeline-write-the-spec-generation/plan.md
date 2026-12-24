# Plan: Auto-fix-all autonomous pipeline: write the spec (generation)

Issue: [1015-auto-fix-all-autonomous-pipeline-write-the-spec-generation.md](../../issues/1015-auto-fix-all-autonomous-pipeline-write-the-spec-generation.md)

## Overview

Finish the spec generation for #1014. The hub and its two parts are already committed on `issue-1015`; what remains is to index the hub in `docs/agents/specs.md` and check the result against the issue's acceptance criteria. This is documentation only, owned by the architect.

## Context

#1015 is the first sub-issue of the Flow A split of #1014. It decides structure only: the part layout, the initial fold map, `Status: Drafting`, the `**Folded by:**` placeholder and the index row. The design answers belong to the two enhancement sub-issues.

Spec: [Spec: Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:b4bf62a6432b2d0c0bc4b66f52ee207b91059369844d017ccc19a5f15cc82eeb`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Index the hub

Add a row to the `## Active specs` table of `docs/agents/specs.md`:

- Spec: `[Auto-fix-all autonomous pipeline](specs/auto-fix-all-autonomous-pipeline/specs.md)`
- Summary: one line, saying that `auto-fix-all` runs enhance, discuss, plan and implement autonomously across a queue, writing genuine blockers back onto the issue.
- Status: `Drafting`

Only the hub is listed, not the parts.

Relies on: [specs.md](../../specs/auto-fix-all-autonomous-pipeline/specs.md#goal)

### Step 2 — Check the hub against the acceptance criteria

Confirm, and fix only if something does not hold:

- The hub has exactly the two parts `autonomous-flow.md` and `blocker-handling.md` under `## Parts`.
- It has `Status: Drafting`, and `Folded by` names the fold sub-issue by its label, with no literal issue number.
- The `## Fold map` covers `Goal`, `Scope` and both parts, with the destinations the issue lists.

Do not answer the parts' open questions.

Relies on: [specs.md](../../specs/auto-fix-all-autonomous-pipeline/specs.md#fold-map)

## Files to Change

- `docs/agents/specs.md` — add the hub's row to `## Active specs`.

## Notes

- `docs/agents/specs.md` requires a bare `#N` in `Folded by`, but the issue requires a label-based placeholder because the fold issue's number is not known. The issue's wording is kept; the number has to be filled in once the fold sub-issue exists.
- `docs/agents/architecture/auto-fix-all-pipeline.md` is not created here; the fold creates it.
