# skill-writer Plan: Fix repo-relative spec paths in generated implementation plans

Main plan: [plan.md](plan.md)

## Shared contracts

Rely on both contracts in [plan.md](plan.md#shared-contracts).

## Implementation Steps

### Step 1 — Copy the Spec line verbatim from the script
In "Record the spec", run the stamp call and copy the `SPEC_LINE=` value verbatim into every place a `Spec:` line goes (single plan, `plan.md` of a split or pointer plan, and each agent file that carries spec lines). Never compose or rewrite that link. State that the plan-relative rule of the "Relies on:" lines never applies to the `Spec:` line.

### Step 2 — Align the referring files
Update the matching sentence in `plan-issue`, and the validation description in `auto-plan-issue/steps/run.md` (all `Spec:` lines of all top-level plan files are checked).

## Files to Change
- `auto-plan-issue/steps/write_plan.md`
- `auto-plan-issue/steps/run.md`
- `plan-issue/steps/write_and_confirm.md`

## Notes
- The architect updates `docs/agents/architecture/spec-pipeline.md` (stamp output and commit validation).
