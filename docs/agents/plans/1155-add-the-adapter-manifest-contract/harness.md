# harness Plan: Add the adapter manifest contract

Main plan: [plan.md](plan.md)

## Shared contracts

- Manifest path: `adapters/<harness>/adapter.json`, for `claude-code` and `pi`.
- Top-level fields, all required, no others: `schemaVersion` (number `1`), `harness` (equal to the folder name), `adapterVersion` (`X.Y.Z`), `harnessVersion` (exactly `min`, `exactForConformance`, both `X.Y.Z`), `discovery` (exactly `skillRoot`, `canonicalSource`, non-empty relative paths), `capabilities`.
- `capabilities`: exactly these 18 keys: `skill.discovery`, `skill.invocation`, `skill.metadata`, `subagent.dispatch`, `subagent.parallel`, `context.handoff`, `context.clear`, `user.structured_choice`, `tty.prompt`, `permission.prompt`, `permission.allowlist`, `unattended.loop`, `unattended.reentry`, `config.resolve`, `shell.execute`, `file.read_write`, `git.operations`, `github.operations`. Each entry has exactly `status` (`native`, `emulated`, `unsupported`), `mechanism` (non-empty string), `proof` (non-empty string).

Spec: [Port Arcanum to Multiple Agent Harnesses](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)
Spec revision: `sha256:03e2050c5c7c18e9cf0863a4ae5baf5a6b5d26b3fe77e43c20892503f9d8d3ec`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Claude Code manifest
Create `adapters/claude-code/adapter.json`: `adapterVersion` `0.1.0`, both harness versions `2.1.302`, `discovery.skillRoot` and `canonicalSource` `../..`, every capability `native` (Claude Code provides the primitive) or `emulated` (an Arcanum script or mod preserves it, for example `context.handoff` through `arcanum-next-step`), proof `claude-code.<capability>`. No `unsupported`.
Relies on: [Adapter Contract](../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#adapter-contract-and-capability-model)

### Step 2 — Pi manifest
Create `adapters/pi/adapter.json`: `adapterVersion` `0.1.0`, both harness versions `1.11.0`, discovery paths `../..`, all 18 capabilities `unsupported`, each `mechanism` stating the reason and the remediation (#1145), proof `pi.<capability>`.
Relies on: [Conformance Matrix](../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#conformance-matrix)

## Files to Change
- `adapters/claude-code/adapter.json` — new
- `adapters/pi/adapter.json` — new
