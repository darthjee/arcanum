# Skill Writer Plan: Spec-first split flow: fold the spec into docs/agents and remove it

Main plan: [plan.md](plan.md)

## Shared contracts

The architect provides the anchors in `docs/agents/architecture/spec-pipeline.md`, listed in the plan's "Destination anchors". Use the plan's "Reference rewrite map" exactly.

## Implementation Steps

### Step 1 — Re-point the fold issue template

`arcanum-split-issue/templates/fold.tmpl.md` line 11 reads: "Follow the spec-first split flow's fold step order (`docs/agents/specs/spec-first-split-flow/fold.md`, while that spec exists)". Replace it with a reference to `docs/agents/architecture/spec-pipeline.md#fold`, and drop the "while that spec exists" qualifier. Keep every template placeholder unchanged.

Then grep the skill folders (`*/SKILL.md`, `*/steps/*.md` and `*/templates/*`) for any other `spec-first-split-flow/` reference, and fix it with the plan's rewrite map.

## Files to Change
- `arcanum-split-issue/templates/fold.tmpl.md`: the fold step-order reference.

## Notes
- Check that the specs which render `fold.tmpl.md` do not assert the old path. If one does, tell the node agent, which owns `core/spec/`.
