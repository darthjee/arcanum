# Scripter Plan: Validate spec hub paths before committing generated plans

Main plan: [plan.md](plan.md)

## Shared contracts

- Match native validation behavior for the effective plan declaration.
- Reject invalid declarations before staging or committing.
- Keep shell/native parity in stdout, stderr, exit behavior, and git side effects.

## Implementation Steps

### Step 1 — Add shell-side validation
Update `auto-plan-issue/scripts/commit_plan_shell.sh` so it reads `plan.md` first and then sorted top-level `*.md` plan files, finds the first column-zero `Spec:` link, and validates the link target through the existing shell-accessible equivalent of the spec hub rules.

Place validation after plan directory and `--extra-path` checks but before `git add`. A malformed or out-of-root declaration must print one actionable stderr error and exit nonzero without staged files or commits.

Keep extra-path validation and commit/push behavior unchanged.

### Step 2 — Add parity coverage
Extend `core/spec/bin/autoPlanIssueCommitPlanParity/` and `core/spec/bin/autoPlanIssueCommitPlanEngineDispatch_spec.js` as needed to prove shell and native implementations accept canonical flat/directory hubs, reject invalid relative/absolute/escaped/malformed declarations, and perform no staging or commit on failure.

## Files to Change
- `auto-plan-issue/scripts/commit_plan_shell.sh` — shell-side fail-fast plan declaration validation.
- `core/spec/bin/autoPlanIssueCommitPlanParity/` — shell/native parity coverage.
- `core/spec/bin/autoPlanIssueCommitPlanEngineDispatch_spec.js` — routing and real-shim coverage if needed.

## CI Checks
- Shell/native parity specs under `core/spec/bin/autoPlanIssueCommitPlanParity/` and `autoPlanIssueCommitPlanEngineDispatch_spec.js`.

## Notes
- If shell cannot safely reuse native `SpecHubPointer`, it must keep one mirrored contract rather than a broadening or looser validator; parity tests are mandatory.
- Do not modify or bypass the existing engine-dispatch shim unless routing itself is found to be incomplete.
