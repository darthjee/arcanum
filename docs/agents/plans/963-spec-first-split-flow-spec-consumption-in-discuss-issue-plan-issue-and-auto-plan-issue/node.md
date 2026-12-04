# Node Plan: Spec-first split flow: spec consumption in discuss-issue, plan-issue and auto-plan-issue

Main plan: [plan.md](plan.md)

## Shared contracts

You produce the native side of `commit_plan.sh --extra-path` exactly as defined in [plan.md](plan.md#commit_plansh---extra-path), in parity with the scripter's shell twin.

## Implementation Steps

### Step 1 — `--extra-path` in `AutoPlanIssueCommitPlan`
- `core/lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan.js`: accept repeated `--extra-path <p>` after the positionals; validate all paths up front (prefix `docs/agents/specs/`, no `..` segment, not absolute, exists under the repo) and throw before any git call on a violation; stage the plan dir plus extra paths, then commit exactly as today.
- Check `core/lib/core/commands.js`'s `auto-plan-issue-commit-plan` entry (argument declaration / usage text) and update it if it constrains argument count.

### Step 2 — Specs
- `core/spec/lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan_spec.js`: no flag (unchanged), one and two extra paths in the same commit, each rejection with no staging.
- `core/spec/bin/autoPlanIssueCommitPlanParity_spec.js`: add the same table so shell and native agree (with the scripter).

## Files to Change
- `core/lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan.js` — the option.
- `core/lib/core/commands.js` — only if its entry needs the new argument shape.
- `core/spec/lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan_spec.js` — unit coverage.
- `core/spec/bin/autoPlanIssueCommitPlanParity_spec.js` — parity coverage.

## CI Checks
- `core`: `yarn test` and `yarn lint` in `core/` (CI job: core).

## Notes
- No new command and no migration-status change: the entrypoint stays `docker`.
