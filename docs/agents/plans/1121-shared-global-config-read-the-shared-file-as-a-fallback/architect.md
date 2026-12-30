# Architect Plan

Main plan: [plan.md](plan.md)

## Shared contracts
Document the read order of [plan.md](plan.md).

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Architecture doc
Add the shared file and the read order to `docs/agents/architecture/shared-state-and-configuration.md`.
Relies on: [specs.md](../../specs/harness-neutral-global-config/specs.md#key-decisions)

## Files to Change
- `docs/agents/architecture/shared-state-and-configuration.md`

## Notes
- Must ship in the same release as #1124 (seed entry).
