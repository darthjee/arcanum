# Shared Plan

Main plan: [plan.md](plan.md)

## Shared contracts
See "Shared contracts" in [plan.md](plan.md): produce `globalFiles.js` and the `ConfigChain` changes.

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Location module and two-file global tier
Add `shared/lib/config/globalFiles.js`; make `ConfigChain` resolve harness then shared, report `origin` and `sources`, create nothing on read, and treat a malformed file on one side as empty while the other applies. Update specs for every case in the spec's Testing list.
Relies on: [resolution.md](../../specs/harness-neutral-global-config/resolution.md)

## Files to Change
- `shared/lib/config/globalFiles.js` — new
- `shared/lib/config/ConfigChain.js` — two global sources
- `shared/spec/config/` — specs, `shared/README.md` if it lists modules

## CI Checks
- `shared`: `yarn test` and `yarn lint` (CI job: `shared`)
