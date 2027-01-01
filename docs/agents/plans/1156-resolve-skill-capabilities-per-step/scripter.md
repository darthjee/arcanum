# scripter Plan: Resolve skill capabilities per step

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

### Step 1 — Shim
Add the native-only shim, following `arcanum/_lib/spec_drift.sh`, and register the command status. Regenerate the entrypoint migration status doc if the generator covers it.

## Files to Change
- `arcanum/_lib/capability_check.sh` — new.
- `arcanum/_lib/migration-status.json` — add `capability-check`.
- `docs/agents/architecture/entrypoint-migration-status.md` — regenerated.
