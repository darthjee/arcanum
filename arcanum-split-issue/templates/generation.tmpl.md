<!-- Template note: used by /arcanum-split-issue (steps/split.md) for the generation sub-issue of a Flow A or Flow B split. Remove this comment from the body. Do not write the "**Spec hub:**" pointer line here: spec_flow_draft.sh `type` stamps it. -->

## Context

%%CONTEXT%%

This issue generates the spec for #%%PARENT%%. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## What to do

- Create the hub and its parts at the path in this issue's pointer. Split the spec into the parts the discussion agreed on, and list them under `## Parts` in the hub.
- Start the hub's `## Fold map`: map every part or section to a destination under `docs/agents`, or to `drop`. Later issues refine it.
- Set the hub `Status` to `Drafting`%%READY_CLAUSE%%.
- Set the hub's `**Folded by:**` to "the sub-issue of #%%PARENT%% that carries the fold type label". Never write a literal issue number there: the fold issue's number is not known when this issue is drafted.
- Add the row for the hub to `docs/agents/specs.md`.

## Acceptance criteria

- The hub exists at the pointer path and every part it lists exists.
- The hub has `Status: Drafting`%%READY_CLAUSE%%, a `## Fold map` and a `**Folded by:**` line that names the fold sub-issue by its label.
- `docs/agents/specs.md` has the row for the hub.

## Dependencies

%%DEPENDENCIES%%
