# Plan: Issue phase query: phase precedence, open-PR detection and failures (enhancement)

Issue: [1058-issue-phase-query-phase-precedence-open-pr-detection-and-failures-enhancement.md](../../issues/1058-issue-phase-query-phase-precedence-open-pr-detection-and-failures-enhancement.md)

## Overview
Refine the three parts of the issue phase query spec with the decisions in the issue, close the hub's open points and set the spec to `Ready`. Documentation only.

## Context
The issue's `### Decisions` section is the input, already grouped by part. Where it differs from the current hub text, the difference is the intended change. The code is written later by the implementation issues from #1059.

Spec: [Spec: Issue phase query](docs/agents/specs/issue-phase-query/specs.md)
Spec revision: `sha256:58a0151ab7973359af01d1fc1f9da711f10c5e3fb28ec001706fd0f309a9cd0c`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Refine the three parts
Apply each group of decisions to its part, editing in place.

- `interface.md`: the constructor-bound id and valid id forms; the new failures (pull request number, missing `labels` array, transferred issue) and the fact that they apply only with no open PR; the error message table; the added test cases.
- `phase-mapping.md`: the first-match order, "every other label is ignored, listed or not" with `auto-shipit` and `Automated` added, the two examples, and `TAG_TO_LABEL` as the source of label names.
- `open-pr-detection.md`: `findOpenPr(branch)`, the request, the `head.ref` and repository id check over every result, the deleted head repository, the base branch, and the non-array response.

Keep the existing `##` headings where possible. A new section inside a part needs no Fold map row, since each part is mapped whole.

Relies on: [interface.md](../../specs/issue-phase-query/interface.md), [phase-mapping.md](../../specs/issue-phase-query/phase-mapping.md), [open-pr-detection.md](../../specs/issue-phase-query/open-pr-detection.md)

### Step 2 — Close the hub and mark it Ready
- In the hub, keep `## Open points` and say there are none.
- Set the hub's `Status` to `Ready`.
- Set the Status column of the spec's row in `docs/agents/specs.md` to `Ready`.
- Check that `## Fold map` still covers every part and every hub section. No change is expected.

Relies on: [specs.md](../../specs/issue-phase-query/specs.md), [Pipeline specs](../../specs.md#pipeline-specs)

## Files to Change
- `docs/agents/specs/issue-phase-query/interface.md` — id binding, failures, error messages, tests
- `docs/agents/specs/issue-phase-query/phase-mapping.md` — precedence order and ignored labels
- `docs/agents/specs/issue-phase-query/open-pr-detection.md` — lookup method and same-repository check
- `docs/agents/specs/issue-phase-query/specs.md` — no open points, status `Ready`
- `docs/agents/specs.md` — index row status `Ready`

## Notes
- No agent split: every change is under `docs/agents/`, which the coordinator (`architect`) owns.
- No code, migration or CI job is affected.
