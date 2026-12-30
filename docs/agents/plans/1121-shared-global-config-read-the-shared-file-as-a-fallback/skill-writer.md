# Skill Writer Plan

Main plan: [plan.md](plan.md)

## Shared contracts
`/arcanum-check-config` output as in [plan.md](plan.md).

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Report the global origin
In `arcanum-check-config/SKILL.md`, say which global file won when `final.origin` is present, and describe the global tier as the harness file then `~/.arcanum/config.json`.
Relies on: [resolution.md](../../specs/harness-neutral-global-config/resolution.md#source-naming)

## Files to Change
- `arcanum-check-config/SKILL.md`
