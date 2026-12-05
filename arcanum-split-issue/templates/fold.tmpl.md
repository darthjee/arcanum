<!-- Template note: used by /arcanum-split-issue (steps/split.md) for the fold sub-issue of a Flow A or Flow B split. Remove this comment from the body. Do not write the "**Spec hub:**" pointer line here: spec_flow_draft.sh `type` stamps it. -->

## Context

%%CONTEXT%%

This is the fold issue for the spec of #%%PARENT%%. It moves the spec's durable content into `docs/agents` and removes the spec. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## What to do

Follow the spec-first split flow's fold step order (`docs/agents/specs/spec-first-split-flow/fold.md`, while that spec exists):

1. Run the `spec_fold_check` preflight (#946) before editing anything. Do not proceed while it refuses.
2. Write each destination named in the hub's `## Fold map`, with its provenance footer ``> Folded from spec `<hub path>` by #<this issue>.``. Fold the final state, in present tense, never pasted verbatim. Create a map destination that does not exist yet.
3. Remove the spec files (or the topic directory) and the hub's row from `docs/agents/specs.md`, last.

Never rewrite historical issues. A re-run with the same map changes nothing and never duplicates folded content or a footer.

## Acceptance criteria

- `spec_fold_check` passes before the edits, and `spec_fold_check --verify` passes on the PR.
- Every destination in the `## Fold map` carries its provenance footer.
- No spec file and no `docs/agents/specs.md` row for the hub remain.

## Dependencies

%%DEPENDENCIES%%
