<!-- Template note: used by /arcanum-split-issue (steps/split.md) for each enhancement sub-issue of a Flow A or Flow B split. Remove this comment from the body. Do not write the "**Spec hub:**" pointer line here: spec_flow_draft.sh `type` stamps it. -->

## Context

%%CONTEXT%%

This issue refines the spec for #%%PARENT%%. The spec hub is the path in this issue's `**Spec hub:**` pointer. Read the hub first; it is the source of truth.

## What to do

- Refine the part or parts named below, in place, in the hub's directory:

%%PARTS%%

- Keep the hub's `## Fold map` in step with the changes: every part or section keeps a destination, or `drop`.
- If this is the enhancement that closes last, set the hub's `Status` to `Ready`. Leave it `Drafting` otherwise.

## Acceptance criteria

- The named parts are refined and consistent with the rest of the hub.
- The `## Fold map` still covers every part and section.
- The hub's `Status` is `Ready` only once the last enhancement has closed.

## Dependencies

%%DEPENDENCIES%%
