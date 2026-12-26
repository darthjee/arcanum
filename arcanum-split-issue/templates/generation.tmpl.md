<!-- Template note: used by /arcanum-split-issue (steps/split.md) for the generation sub-issue of a Flow A or Flow B split. Remove this comment from the body, but keep the two `fold-issue` marker comments under "What to do" exactly as written, around the filled text: the link step later replaces what is between them. Do not write the "**Spec hub:**" pointer line here: spec_flow_draft.sh `type` stamps it. -->

## Context

%%CONTEXT%%

This issue generates the spec for #%%PARENT%%. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## What to do

- Create the hub and its parts at the path in this issue's pointer. Split the spec into the parts the discussion agreed on, and list them under `## Parts` in the hub.
- Start the hub's `## Fold map`: map every part or section to a destination under `docs/agents`, or to `drop`. Later issues refine it.
- Set the hub `Status` to `Drafting`%%READY_CLAUSE%%.
- Set the hub's `**Folded by:**` to the bare `#N` of the fold issue, with no other words. The fold issue is <!-- fold-issue -->the sub-issue of #%%PARENT%% labelled `Spec Fold`<!-- /fold-issue -->.
- Add the row for the hub to `docs/agents/specs.md`.

## Acceptance criteria

- The hub exists at the pointer path and every part it lists exists.
- The hub has `Status: Drafting`%%READY_CLAUSE%%, a `## Fold map` and a `**Folded by:**` line that names the fold issue as a bare `#N`.
- `docs/agents/specs.md` has the row for the hub.

## Dependencies

%%DEPENDENCIES%%
