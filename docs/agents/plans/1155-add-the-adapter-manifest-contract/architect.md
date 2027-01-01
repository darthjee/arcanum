# architect Plan: Add the adapter manifest contract

Main plan: [plan.md](plan.md)

## Shared contracts

- Manifest path: `adapters/<harness>/adapter.json`, for `claude-code` and `pi`.
- Top-level fields, all required, no others: `schemaVersion` (number `1`), `harness` (equal to the folder name), `adapterVersion` (`X.Y.Z`), `harnessVersion` (exactly `min`, `exactForConformance`, both `X.Y.Z`), `discovery` (exactly `skillRoot`, `canonicalSource`, non-empty relative paths), `capabilities`.
- `capabilities`: exactly these 18 keys: `skill.discovery`, `skill.invocation`, `skill.metadata`, `subagent.dispatch`, `subagent.parallel`, `context.handoff`, `context.clear`, `user.structured_choice`, `tty.prompt`, `permission.prompt`, `permission.allowlist`, `unattended.loop`, `unattended.reentry`, `config.resolve`, `shell.execute`, `file.read_write`, `git.operations`, `github.operations`. Each entry has exactly `status` (`native`, `emulated`, `unsupported`), `mechanism` (non-empty string), `proof` (non-empty string).

Spec: [Port Arcanum to Multiple Agent Harnesses](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)
Spec revision: `sha256:03e2050c5c7c18e9cf0863a4ae5baf5a6b5d26b3fe77e43c20892503f9d8d3ec`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Documentation
Record the `adapters/` root folder in `docs/agents/folder-structure.md` and the manifest contract (location of schema and validator, failure behavior) in `docs/agents/architecture/overview-and-layout.md`.

## Files to Change
- `docs/agents/folder-structure.md` — add `adapters/`
- `docs/agents/architecture/overview-and-layout.md` — adapter manifest contract
