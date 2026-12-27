# Architect Plan: Auto-fix-all autonomous pipeline: resume from phase

Main plan: [plan.md](plan.md)

## Shared contracts

- `auto-fix-all` starts at the phase returned by `auto-fix-all-resume-step`; see [plan.md](plan.md#shared-contracts).

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Update the docs that become false
Say that `auto-fix-all` starts each id at its current phase, not always at enhance. Do not edit the spec: the fold (#1019) moves it.

## Files to Change
- `README.md` — the `/auto-fix-all` row.
- `docs/agents/architecture/skill-finish.md` — the enhance and discuss runs are spawned only when the start step calls for them.


## Notes
- #1019 is already blocked by #1032, so the spec stays until this ships.
