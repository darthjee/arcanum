# Scripter Plan: Spec-first split flow: fold the spec into docs/agents and remove it

Main plan: [plan.md](plan.md)

## Shared contracts

The architect provides the anchors in `docs/agents/architecture/spec-pipeline.md`, listed in the plan's "Destination anchors". Use the plan's "Reference rewrite map" exactly.

## Implementation Steps

### Step 1 — Re-point shell header comments

Replace the spec reference in each script's header comment. Change comments only: no behaviour changes.

| File | Old reference | New reference |
| --- | --- | --- |
| `arcanum/_lib/spec_resolve.sh` | `resolver.md` | `docs/agents/architecture/spec-pipeline.md#resolver` |
| `arcanum/_lib/spec_dialogue.sh` | `interaction.md` ("The resolver dialogue") | `…/spec-pipeline.md#the-resolver-dialogue` |
| `arcanum/_lib/issue_body_push.sh` | `guard.md` | `…/spec-pipeline.md#push-guard` |
| `arcanum/_lib/issue_blockers.sh` | `ordering.md` | `…/spec-pipeline.md#blocked-by-ordering` |
| `arcanum/_lib/spec_fold_check.sh` | `fold.md` | `…/spec-pipeline.md#preflight-spec_fold_check` |
| `arcanum-split-issue/scripts/spec_flow_prompt.sh` | `interaction.md` ("Output contract") | `…/spec-pipeline.md#the-splits-flow-question` |

Then run `grep -rn "spec-first-split-flow/" arcanum/_lib */scripts` and fix any reference the table missed.

## Files to Change
- The 6 scripts listed above: comment-only edits.

## CI Checks
- Run the repo's shell lint (shellcheck) on the touched scripts.

## Notes
- Keep the existing comment wrapping style.
