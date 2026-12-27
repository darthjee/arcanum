# Issue: Issue phase query: fold the spec into docs/agents (fold)

**Spec hub:** [docs/agents/specs/issue-phase-query/specs.md](docs/agents/specs/issue-phase-query/specs.md)

## Description
This is the fold issue for the spec of #1056, the epic for the code-only `Issue` entity that answers an issue's current phase for the `auto-fix-all` pipeline (#1032).

It moves the spec's durable content into `docs/agents` and removes the spec. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## Problem
The entity is implemented (#1064, #1065), but its contract still lives in a spec, which is a temporary pipeline artifact. #1032 will rely on that contract.

## Expected Behavior
- `docs/agents/architecture/issue-phase.md` (new) describes, in present tense, the durable content of `interface.md`, `phase-mapping.md` and `open-pr-detection.md`.
- `docs/agents/architecture.md` lists the new document in its table.
- The spec directory `docs/agents/specs/issue-phase-query/` and its row in `docs/agents/specs.md` are gone.

## Solution
Follow the fold step order in [Spec Pipeline: Fold](docs/agents/architecture/spec-pipeline.md#fold):

1. Run the `spec_fold_check` preflight before editing anything. Do not proceed while it refuses.
2. Write each destination named in the hub's `## Fold map`, with its provenance footer ``> Folded from spec `<hub path>` by #1060.``. Fold the final state, in present tense, never pasted verbatim. Where the spec and the merged code disagree, write what the code does. Create a map destination that does not exist yet.
3. Add the new document to the table in `docs/agents/architecture.md`.
4. Remove the spec directory and the hub's row from `docs/agents/specs.md`, last.
5. Run the post-fold verification (`spec_fold_check --verify`).

Never rewrite historical issues. A re-run with the same map changes nothing and never duplicates folded content or a footer.

This is documentation only, owned by `architect`. The implementation issues that blocked it (#1064, #1065) are closed.

### Acceptance criteria
- `spec_fold_check` passes before the edits, and `spec_fold_check --verify` passes on the PR.
- Every destination in the `## Fold map` carries its provenance footer.
- No spec file and no `docs/agents/specs.md` row for the hub remain.
