# node Plan: Fix repo-relative spec paths in generated implementation plans

Main plan: [plan.md](plan.md)

## Shared contracts

Produce both contracts in [plan.md](plan.md#shared-contracts): the `SPEC_LINE=` line of `spec-drift --stamp`, and the all-lines validation of the native commit command.

## Implementation Steps

### Step 1 — Print the canonical Spec line
Extend the `--stamp` mode of `SpecDrift` to print `SPEC_LINE=`. Check mode is unchanged.

### Step 2 — Validate every Spec line and cover split plans
Change `AutoPlanIssueCommitPlan._validateSpecDeclaration` so it no longer returns after the first declaration. Add regression specs: a bad `../../specs/...` line in a second file (split plan and single-owner pointer plan) is rejected, and a real split-plan fixture built from the stamped `SPEC_LINE` passes commit validation, spec drift and spec preflight.

## Files to Change
- `core/lib/commands/shared/SpecDrift.js` — emit `SPEC_LINE=`.
- `core/lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan.js` — validate all declarations.
- `core/spec/` — the matching specs.

## CI Checks
- `core`: the `core` test and lint targets (see `.circleci/config.yml`)
