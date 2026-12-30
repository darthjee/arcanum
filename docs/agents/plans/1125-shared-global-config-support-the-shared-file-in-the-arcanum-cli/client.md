# Client Plan: Shared global config: support the shared file in the arcanum CLI

Main plan: [plan.md](plan.md)

## Overview
`cli/` gains the `--shared` flag, `origin` reporting, the new write targeting, refusals, warnings and skew checks for `~/.arcanum/config.json`. The read and write logic already lives in `shared/lib/config/` (`ConfigChain`, `GlobalConfigWriter`, `globalFiles`): consume it, do not duplicate it.

## Context
Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — CLI behaviour
Implement targeting (`--shared`, `--claude-config-dir`), refusals and read warnings, `get`, `list`, `set`, `unset`, `setup`, `info`, `doctor`, shortcuts, help, and version skew for the shared file (including the older-install note and the `shared` migration versions embedded by the build). Specs use a temporary `HOME`.
Relies on: [cli.md](../../specs/harness-neutral-global-config/cli.md), [writes.md](../../specs/harness-neutral-global-config/writes.md#choosing-the-target), [runtime.md](../../specs/harness-neutral-global-config/runtime.md#version-skew)

### Step 2 — Guides and docs
Describe the shared file in the end-user guides, tell users to upgrade the CLI (an older one may report a shared value as unset), and update the CLI architecture docs and `cli/README.md`.
Relies on: [runtime.md](../../specs/harness-neutral-global-config/runtime.md#older-cli)

## Files to Change
- `cli/lib/`, `cli/spec/`, `cli/scripts/build.mjs` — behaviour and specs
- `cli/README.md`, `docs/guides/arcanum-cli.md`, `docs/guides/arcanum-global-config.md` — user documentation
- `docs/agents/architecture/arcanum-cli.md`, `docs/agents/architecture/arcanum-cli/` — CLI architecture

## CI Checks
- `cli`: `make cli-check` (CI jobs: `cli`, `cli-node-floor`)

## Notes
- A change needed in `shared/` belongs to the `shared` agent: report it rather than editing it.
