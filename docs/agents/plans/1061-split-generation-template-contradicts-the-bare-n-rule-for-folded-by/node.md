# node Plan: Split generation template contradicts the bare #N rule for Folded by

Main plan: [plan.md](plan.md)

## Shared contracts

Replace whatever is between `<!-- fold-issue -->` and `<!-- /fold-issue -->` in the generation issue's body with `#<fold issue number>`, keeping both markers. `spec_flow_link.sh` stdout and exit codes do not change.

## Implementation Steps

### Step 1 — Stamp the fold number in the link step
In `ArcanumSplitIssueSpecFlowLink`, on the Flow A / Flow B path only (not spec-driven, not Flow C), after `_ensureEdges(edges)` and before `manifest.delete()`:

- take the generation and fold ids from `_idsByType(typed)`;
- read the generation issue with `issueClient(...).getIssue(id)`;
- replace the marked span; when the body has no markers, or the result equals the current body, make no update;
- otherwise call `updateIssue(id, { body })` with no title, so only the body changes.

Keep the replacement in a small pure helper if that keeps the command readable. A failed read or update is not caught: the existing `run` wrapper reports `STATUS=failed` and the manifest is kept. Nothing outside the span changes, so the `**Spec hub:**` line survives. Update the class JSDoc.

Specs (`ArcanumSplitIssueSpecFlowLink_spec.js`, using `fakeGithubWorld`'s `updates` and `failUpdateFor`):

- the number is stamped in Flow A and in Flow B;
- a body without markers is not updated;
- a re-run makes no update;
- the pointer line and the rest of the body are unchanged;
- a failed update gives `STATUS=failed` and keeps the manifest, and a re-run finishes.

### Step 2 — Document the stamp
In `docs/agents/architecture/spec-pipeline.md`, next to "Blocked-by ordering" and the dependency-link text, say that after the push the link step writes the fold issue's `#N` into the generation issue's marked span, so the generation issue can set `**Folded by:**` as `docs/agents/specs.md` requires.

## Files to Change
- `core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink.js` — stamp the fold number.
- `core/spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink_spec.js` — cover the cases above.
- `core/spec/support/factories/fakeGithubWorld.js` — only if a `GET` of a created issue does not already reflect its body.
- `docs/agents/architecture/spec-pipeline.md` — describe the stamp.

## CI Checks
- `core`: `make core-test` (CI job: `test`)
- `core`: `make core-lint` (CI job: `checks`)

## Notes
- The command is native-only, so there is no shell twin to update.
- No migration is needed.
