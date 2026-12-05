# spec-flow-link spec-driven branch

Relies on: [reentrancy.md#dependency-links](../../../specs/spec-first-split-flow/reentrancy.md#dependency-links), [reentrancy.md#trust-boundaries](../../../specs/spec-first-split-flow/reentrancy.md#trust-boundaries), [ordering.md](../../../specs/spec-first-split-flow/ordering.md).

Extend `ArcanumSplitIssueSpecFlowLink._link`. When the manifest is spec-driven:

1. Label every typed sub-issue (all `implementation`) with `SpecTypeLabelApplier`. This step is all-or-nothing, as today.
2. Build the implementation edges with `specDrivenEdges`.
3. Resolve the fold issue:
   - Read the recorded hub file and parse it with `SpecHubMetadata`.
   - `foldIssueNumber(foldedBy)` must give a bare number.
   - `getIssue(n)` must be open and carry the fold type label (`SpecTypeLabels.labelFor('fold')`).
   - The issue must belong to the same repository: compare `repository_url` with the resolved `owner/repo`.
   - On any failure, set `FOLD=none` and `FOLD_PROBLEM=<reason>`, and create no fold links.
   - On success, add one edge per implementation issue: the fold issue is blocked by it.
4. Create every edge best-effort: reuse `_ensureEdges`, but catch per edge. For each failed edge, read the blocker's database id if possible, and print `FAILED_LINK=gh api -X POST repos/<owner>/<repo>/issues/<blocked>/dependencies/blocked_by -F issue_id=<id>`. If the database id can't be read, use `<blocker database id of #N>` as the placeholder. Build the line only from validated numbers and the resolved `owner/repo`.
5. Print the plan.md output. Delete the manifest only when no link failed, so a re-run retries only the missing edges.

Flow A/B and Flow C paths are unchanged, including their all-or-nothing behaviour.

Specs: extend `ArcanumSplitIssueSpecFlowLink_spec.js`, against `fakeGithubWorld`, with:
- the happy path (labels, implementation edges, fold edges, `FOLD=<n>`);
- each `FOLD_PROBLEM` case: missing, non-numeric, closed, no fold label, other repository;
- one edge that fails, giving a `FAILED_LINK` line, exit 0 and the manifest kept;
- a re-run after a partial failure creates only the missing edge.

## Files to Change
- `core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink.js` — the spec-driven branch.
- `core/spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink_spec.js` — the new cases.
