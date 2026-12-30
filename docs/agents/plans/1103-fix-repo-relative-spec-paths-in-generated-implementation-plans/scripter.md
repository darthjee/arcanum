# scripter Plan: Fix repo-relative spec paths in generated implementation plans

Main plan: [plan.md](plan.md)

## Shared contracts

Mirror contract 2 in [plan.md](plan.md#shared-contracts) in the shell implementation. Contract 1 is native-only; only update the header comment of `spec_drift.sh` if it lists the output.

## Implementation Steps

### Step 1 — Validate every Spec line in the shell commit script
`validate_spec_declaration` must check all `Spec:` lines of all top-level plan files instead of returning after the first. Keep the error message identical to the native one and stay compatible with bash 3.2.

## Files to Change
- `auto-plan-issue/scripts/commit_plan_shell.sh` — validate all declarations.
- `arcanum/_lib/spec_drift.sh` — header comment, if applicable.
