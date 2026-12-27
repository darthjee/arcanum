# Node Plan: Auto-fix-all autonomous pipeline: resume from phase

Main plan: [plan.md](plan.md)

## Shared contracts

- **Command:** `auto-fix-all-resume-step <repo_path> <id>`, native-only.
- **Shim:** `auto-fix-all/scripts/resume_step.sh <repo_path> <id>`.
- **Output:** one stdout line, `START=<enhance|discuss|plan|implement|monitor>`, exit 0.
- **Fallback:** if the phase query fails or returns an unknown value, a warning goes to stderr, stdout is `START=enhance`, exit 0. A usage error exits 1.
- **Phase source:** the Issue entity from #1056. The command never reads labels itself.

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Add the resume-step command
Add `AutoFixAllResumeStep`, which gets the phase from the Issue entity delivered by #1056 and maps it to `START=`. Apply the fallback from the contract. Register `auto-fix-all-resume-step` in the dispatcher's command table with `context: 'repo'`. Do not add a second label-to-phase table here.
Relies on: [resume from phase](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#resume-from-phase)

### Step 2 — Cover the mapping
Specs for every row of the spec's table, a failing query, an unknown phase and a usage error.
Relies on: [resume from phase](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#resume-from-phase)

## Files to Change
- `core/lib/commands/auto-fix-all/AutoFixAllResumeStep.js` — new command.
- `core/lib/core/commands.js` — register it.
- `core/spec/lib/commands/auto-fix-all/AutoFixAllResumeStep_spec.js` — new specs.


## CI Checks
- `core`: `make core-check`
- `core`: `make core-report` (duplication, non-blocking)

## Notes
- The entity decides precedence (open PR wins, furthest stage wins). Do not repeat it in this command.
