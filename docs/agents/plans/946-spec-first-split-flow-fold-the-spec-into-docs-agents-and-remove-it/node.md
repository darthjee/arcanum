# Node Plan: Spec-first split flow: fold the spec into docs/agents and remove it

Main plan: [plan.md](plan.md)

## Shared contracts

The architect provides the anchors in `docs/agents/architecture/spec-pipeline.md`, listed in the plan's "Destination anchors". Use the plan's "Reference rewrite map" exactly.

## Implementation Steps

### Step 1 — Re-point JSDoc references

In each file below, replace the `docs/agents/specs/spec-first-split-flow/<part>.md[#anchor]` reference in its header or class comment with the mapped `docs/agents/architecture/spec-pipeline.md#<anchor>`. Change comments only: no behaviour changes, and do not edit test fixtures in `core/spec/`.

| File | Old reference | New anchor |
| --- | --- | --- |
| `core/lib/utils/spec-hub/SpecHubPointer.js` | `pointer.md` | `#issue-to-spec-pointer` |
| `core/lib/utils/spec-hub/SpecResolver.js` | `resolver.md` | `#resolver` |
| `core/lib/utils/spec-hub/SpecGitEvidence.js` | `resolver.md#git-evidence-for-missing` | `#git-evidence-for-missing` |
| `core/lib/utils/spec-hub/SpecRestore.js` | `resolver.md#restore-semantics` | `#restore-semantics` |
| `core/lib/utils/spec-hub/SpecPushGuard.js` | `guard.md` | `#push-guard` |
| `core/lib/utils/spec-hub/SpecCoverage.js` | `reentrancy.md#coverage` | `#coverage` |
| `core/lib/utils/spec-hub/SpecDialogueMenu.js` | `interaction.md#the-resolver-dialogue` | `#the-resolver-dialogue` |
| `core/lib/commands/shared/SpecDialogue.js` | `interaction.md#the-resolver-dialogue` | `#the-resolver-dialogue` |
| `core/lib/utils/spec-hub/SpecFoldPreflight.js` | `fold.md` | `#preflight-spec_fold_check` |
| `core/lib/utils/spec-hub/SpecFoldVerify.js` | `fold.md#post-fold-verification` | `#post-fold-verification` |
| `core/lib/utils/spec-hub/SpecFoldFooter.js` | `fold.md#provenance-footer` | `#provenance-footer` |
| `core/lib/commands/shared/SpecFoldCheck.js` | `fold.md` | `#fold` |
| `core/lib/utils/queue/BlockedEntryCheck.js` | `ordering.md` | `#blocked-by-ordering` |
| `core/lib/utils/issue/BlockerReport.js` | `ordering.md` | `#blocked-by-ordering` |

Then run `grep -rn "spec-first-split-flow/" core/lib` and fix any reference the table missed.

### Step 2 — Lint

Run the core lint and tests to confirm that only comments changed.

## Files to Change
- The 14 `core/lib/` files listed above: comment-only edits.

## CI Checks
- `core`: `make core-test` and `make core-lint`, or `yarn test` and `yarn lint` in `core/` (CI job: core).

## Notes
- Re-wrap JSDoc lines to the existing width if a path changes length.
