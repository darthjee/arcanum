# Plan: Add the adapter manifest contract

Issue: [1155-add-the-adapter-manifest-contract.md](../../issues/1155-add-the-adapter-manifest-contract.md)

## Overview
Add the version-1 adapter manifest schema, capability vocabulary and validator in `core/lib/`, the two checked-in manifests under `adapters/`, specs for all of them, and the docs. Only new behavior-neutral files; nothing calls the validator yet.

Spec: [Port Arcanum to Multiple Agent Harnesses](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)
Spec revision: `sha256:03e2050c5c7c18e9cf0863a4ae5baf5a6b5d26b3fe77e43c20892503f9d8d3ec`
The spec wins on technical detail; the issue on scope.

## Agents involved

- [harness](harness.md)
- [node](node.md)
- [architect](architect.md)

## Shared contracts

- Manifest path: `adapters/<harness>/adapter.json`, for `claude-code` and `pi`.
- Top-level fields, all required, no others: `schemaVersion` (number `1`), `harness` (equal to the folder name), `adapterVersion` (`X.Y.Z`), `harnessVersion` (exactly `min`, `exactForConformance`, both `X.Y.Z`), `discovery` (exactly `skillRoot`, `canonicalSource`, non-empty relative paths), `capabilities`.
- `capabilities`: exactly these 18 keys: `skill.discovery`, `skill.invocation`, `skill.metadata`, `subagent.dispatch`, `subagent.parallel`, `context.handoff`, `context.clear`, `user.structured_choice`, `tty.prompt`, `permission.prompt`, `permission.allowlist`, `unattended.loop`, `unattended.reentry`, `config.resolve`, `shell.execute`, `file.read_write`, `git.operations`, `github.operations`. Each entry has exactly `status` (`native`, `emulated`, `unsupported`), `mechanism` (non-empty string), `proof` (non-empty string).
- Validator API (node): `core/lib/utils/adapter/AdapterManifestValidator.js`, `new AdapterManifestValidator({ rootDir }).load(harness)` returns the parsed manifest from `<rootDir>/adapters/<harness>/adapter.json` or throws `AdapterManifestError` naming the manifest path and the offending field.
- `harness` writes the manifests first or in parallel; `node`'s specs for the checked-in manifests rely only on this contract.
