# node Plan: Resolve skill capabilities per step

Main plan: [plan.md](plan.md)

## Shared contracts

- Shim: `arcanum/_lib/capability_check.sh <repo_path> <skill_name> <name>...`, native-only, command `capability-check`, `migration-status.json` status `native`, `--needs=global-config`, forwards `HOME` and `ARCANUM_HARNESS`.
- `<skill_name>` is the skill folder name. The manifest, `proofs.json` and `SKILL.md` are read from the arcanum install root.
- Harness: `ARCANUM_HARNESS`, `claude-code` when unset or empty.
- Stdout: `SKILL=<skill>`, `HARNESS=<harness>`, then one block per name in argument order:
  - available: `NAME=<name>`, `STATUS=available`, `CAPABILITY=<selected id>`;
  - blocked: `NAME=<name>`, `STATUS=blocked`, then per tried capability `CAPABILITY=<id>`, `REASON=undeclared|missing|unsupported|unproven`, `MECHANISM=<manifest mechanism, empty when there is none>`, `DIAGNOSTIC=<sentence naming skill, capability, harness, reason and mechanism>`.
- Exit `0` all available, `3` any blocked, `1` error (bad arguments, unknown skill or harness, bad manifest, proofs or declaration).
- Proofs: `adapters/<harness>/proofs.json`, a JSON list of proof id strings. Missing file proves nothing; malformed is an error.
- Frontmatter: `requires:` block list of capability ids; optional `alternatives:` map of name to block list of capability ids. Two-space indentation, block style only.
- Call in skill prose: on exit `0` continue; on `3` or `1` do not run that step, relay the `DIAGNOSTIC=` lines (or the error), and take the step's existing failure path, with no prompt in an unattended run.

Spec: [Port Arcanum to Multiple Agent Harnesses](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)
Spec revision: `sha256:03e2050c5c7c18e9cf0863a4ae5baf5a6b5d26b3fe77e43c20892503f9d8d3ec`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Command
Add the `capability-check` command (`context: 'repo'`): parse the declaration, load the manifest with `AdapterManifestValidator` (`INSTALL_ROOT`), load proofs, resolve each name (alternatives in declared order), validate skill and harness names before building paths. Exit 3 through `DispatchFailure` with the stdout.
Relies on: [specs.md](../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#reporting-fallback-and-step-level-failures)

### Step 2 — Specs
Unit specs (native, emulated, unproven, unsupported, missing, undeclared, order, manifest and proof failures, diagnostics); a routing spec running the shim in every `engine.mode` including `ARCANUM_HARNESS` forwarding; a spec validating every checked-in `SKILL.md` declaration, that none is blocked on `claude-code`, and that every `capability_check.sh` call in skill markdown names only what its owning skill declares.

## Files to Change
- `core/lib/commands/shared/CapabilityCheck.js`, `core/lib/utils/adapter/` — new code.
- `core/lib/core/commands.js` — register.
- `core/spec/` — specs.

## CI Checks
- `core`: `cd core && yarn test && yarn lint && yarn duplication` (CircleCI `test` jobs)
