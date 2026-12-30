# Node Plan: Shared global config: keep a migration pointer per global file

Main plan: [plan.md](plan.md)

## Shared contracts

See [plan.md](plan.md#shared-contracts); specs rely on scripter's runner changes.

## Implementation Steps

### Step 1 — Runner specs
Cover pointer ownership with and without a harness folder, the folder appearing later, both locations unresolved, `origin` validation, `SHARED=`, a skipped and a refused write halting (including `skippable`), and the seed entry. Use a temporary `HOME` and temporary harness directories.
Relies on: [Testing](../../specs/harness-neutral-global-config/runtime.md#testing)

## Files to Change
- `core/spec/bin/` (new and existing migration specs)

## CI Checks
- `core`: `yarn test` and `yarn lint`, through the Docker targets.

## Notes
- Follow the migration spec path conventions in `per-repo-migrations.md`.
