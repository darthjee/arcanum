# Node Plan: Validate spec hub paths before committing generated plans

Main plan: [plan.md](plan.md)

## Shared contracts

- Reuse `SpecHubPointer` for canonical hub validation.
- Match `SpecDrift`'s first declaration semantics across `plan.md` and top-level split/single-owner plan Markdown files.
- Validation must complete before staging or pushing.

## Implementation Steps

### Step 1 — Add plan-declaration validation to the native commit command
In `core/lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan.js`, add a pure or local parser that finds the effective `Spec:` link using the same candidate order and regex semantics as `SpecDrift`. Validate the extracted target with `SpecHubPointer.isHubPath` (and, where useful, `SpecHubPointer.format`) so malformed links, mismatches, escaped paths, absolute paths, `..`, `./`, `//`, and out-of-root paths receive one actionable error.

Run validation after the plan directory exists check but before `git add`, `git commit`, or `git push`. The error should state that the plan must use a repo-relative hub path in either canonical form and include the offending declaration/path.

### Step 2 — Add native unit coverage
Extend `core/spec/lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan/` with cases for canonical flat and directory hubs, plan-directory-relative links, absolute and escaped paths, malformed links, split plans, single-owner pointer plans, and no declaration.

Verify invalid declarations produce an error and that no git add/commit/push call occurs. Verify valid declarations pass through the existing staging and push flow unchanged.

## Files to Change
- `core/lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan.js` — add plan declaration validation before git operations.
- `core/spec/lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan/` — native unit coverage for valid and invalid declarations.

## CI Checks
- `core`: `yarn jasmine` or the repository's documented targeted test command for `core/spec/lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan/`.

## Notes
- Do not duplicate `SpecHubPointer` allowlist logic; route canonical validation through that existing utility.
- Preserve `SpecDrift` behavior for no declaration, stale specs, missing specs, and spec revision checks.
