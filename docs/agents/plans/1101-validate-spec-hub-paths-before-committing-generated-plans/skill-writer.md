# Skill Writer Plan: Validate spec hub paths before committing generated plans

Main plan: [plan.md](plan.md)

## Shared contracts

- Skill prose must direct agents to the commit script and must not reimplement path parsing or validation.
- Canonical generated `Spec:` links must remain repo-relative.

## Implementation Steps

### Step 1 — Clarify plan generation output
Update `auto-plan-issue/steps/write_plan.md` so plan authors and agents are explicitly told to emit canonical repo-relative hub link targets such as `docs/agents/specs/<topic>.md` or `docs/agents/specs/<topic>/specs.md`, never plan-directory-relative prefixes.

Keep the existing spec stamp, split threshold, and split/single-owner file conventions unchanged.

### Step 2 — Document commit-boundary failure behavior
Update the plan commit section in `auto-plan-issue/steps/run.md` if needed to state that `commit_plan.sh` validates the effective plan declaration before staging or pushing and that an invalid declaration fails the plan run with an actionable message.

## Files to Change
- `auto-plan-issue/steps/write_plan.md` — canonical repo-relative spec link contract.
- `auto-plan-issue/steps/run.md` — commit-boundary validation instruction, if needed.

## CI Checks
- Skill reviewer check for complex inline bash or duplicated validation logic.

## Notes
- Deterministic path validation remains in the commit script/native command, not in skill Markdown.
