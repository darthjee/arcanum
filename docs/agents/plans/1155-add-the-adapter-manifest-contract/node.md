# node Plan: Add the adapter manifest contract

Main plan: [plan.md](plan.md)

## Shared contracts

- Manifest path: `adapters/<harness>/adapter.json`, for `claude-code` and `pi`.
- Top-level fields, all required, no others: `schemaVersion` (number `1`), `harness` (equal to the folder name), `adapterVersion` (`X.Y.Z`), `harnessVersion` (exactly `min`, `exactForConformance`, both `X.Y.Z`), `discovery` (exactly `skillRoot`, `canonicalSource`, non-empty relative paths), `capabilities`.
- `capabilities`: exactly these 18 keys: `skill.discovery`, `skill.invocation`, `skill.metadata`, `subagent.dispatch`, `subagent.parallel`, `context.handoff`, `context.clear`, `user.structured_choice`, `tty.prompt`, `permission.prompt`, `permission.allowlist`, `unattended.loop`, `unattended.reentry`, `config.resolve`, `shell.execute`, `file.read_write`, `git.operations`, `github.operations`. Each entry has exactly `status` (`native`, `emulated`, `unsupported`), `mechanism` (non-empty string), `proof` (non-empty string).
- The manifests are written by `harness`; their values are listed in the issue's "Manifest values" table.

Spec: [Port Arcanum to Multiple Agent Harnesses](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)
Spec revision: `sha256:03e2050c5c7c18e9cf0863a4ae5baf5a6b5d26b3fe77e43c20892503f9d8d3ec`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Schema, vocabulary and validator
Under `core/lib/utils/adapter/`, add the capability vocabulary, the version-1 schema as code and `AdapterManifestValidator` (`new AdapterManifestValidator({ rootDir }).load(harness)`), plus `AdapterManifestError` under `core/lib/utils/errors/`. No new dependency. Check the harness name against `^[a-z0-9]+(-[a-z0-9]+)*$` before building a path. Fail on a missing or unreadable file, invalid JSON, unknown `schemaVersion`, schema violation, unknown capability identifier or unknown field, with a diagnostic naming the manifest path and the offending field. No command or shim.
Relies on: [Adapter Contract](../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#adapter-contract-and-capability-model)

### Step 2 — Specs
Under `core/spec/lib/utils/adapter/`, cover the schema, each failure case, and the two checked-in manifests (including that `claude-code` has no `unsupported` capability; do not assert `pi` statuses, since #1145 upgrades them).

## Files to Change
- `core/lib/utils/adapter/` — new
- `core/lib/utils/errors/AdapterManifestError.js` — new
- `core/spec/lib/utils/adapter/` — new

## CI Checks
- `core`: `yarn test`, `yarn lint` (CI jobs: `test`, `checks`)
