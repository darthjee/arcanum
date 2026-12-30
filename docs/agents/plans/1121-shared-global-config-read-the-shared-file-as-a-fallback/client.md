# Client Plan

Main plan: [plan.md](plan.md)

## Shared contracts
Use `globalFiles.js` and `ConfigChain` as described in [plan.md](plan.md).

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Effective global reads in the CLI
`cli/lib/tierFiles.js` resolves the global tier over the harness then shared file (also when `--claude-config-dir` chooses the harness file), using `globalFiles.js`. Commands that resolve a value (`get`, setup current values, shortcuts) see the effective value; `get` JSON adds `origin`, and `--all-tiers --json` adds `tiers.global.sources`. Pass `HOME` to every `ConfigChain` built with a custom env. Write paths keep reading and writing the harness file only. Use `harnessDir` for the default account directory.
Relies on: [cli.md](../../specs/harness-neutral-global-config/cli.md#naming-the-two-sources), [resolution.md](../../specs/harness-neutral-global-config/resolution.md)

## Files to Change
- `cli/lib/tierFiles.js`, `cli/lib/target.js`, `cli/lib/commands/config/`, `cli/spec/`

## CI Checks
- `cli`: `yarn test` and `yarn lint` (CI job: `cli`)

## Notes
- `--shared`, row formats, warnings, `list`, `info`, `doctor` and guides belong to #1125.
