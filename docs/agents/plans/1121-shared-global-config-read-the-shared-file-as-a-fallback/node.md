# Node Plan

Main plan: [plan.md](plan.md)

## Shared contracts
Consume `globalFiles.js` and `ConfigChain`; produce the `/arcanum-check-config` JSON shape of [plan.md](plan.md).

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Core classes and check-config
Report `sources`/`origin` in `ArcanumCheckConfig`; make `ClaudeContext#configDir` use `harnessDir`; verify other `ConfigChain` consumers (`NamespacedBooleanKeyConfig`, `SplitFlowConfig`, `AgentEmail` users, `NextStepPrompt`) read through the fallback and pass `HOME`. Writes stay on the harness file.
Relies on: [resolution.md](../../specs/harness-neutral-global-config/resolution.md#source-naming)

### Step 2 — Parity and spec isolation
Add shell/JavaScript parity specs over the four files with a temporary `HOME`; keep existing specs from reading the real `~/.arcanum`.

## Files to Change
- `core/lib/commands/arcanum-check-config/ArcanumCheckConfig.js`, `core/lib/context/ClaudeContext.js`
- `core/spec/` — specs and parity

## CI Checks
- `core`: `yarn test` and `yarn lint` (CI job: `test`)
