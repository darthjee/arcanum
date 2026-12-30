# Scripter Plan: Shared global config: target, unset and protect global writes

Main plan: [plan.md](plan.md)

## Shared contracts

Stderr lines (shell and core identical; stdout unchanged; exit `0`):

- `arcanum: wrote <namespace>.<key> to <file>`
- `arcanum: <namespace>.<key> unchanged; no global config file written`
- `Warning: <file> is malformed — '<namespace>.<key>' was not written.`
- `Warning: could not resolve the shared global config (HOME is unset) — '<namespace>.<key>' was not written; --claude-config-dir writes to a harness file.`
- `Warning: could not create the global config directory for <file> — '<namespace>.<key>' was not written.`
- `Warning: <dir> is not a directory — '<namespace>.<key>' was not written.` (explicit harness target only)

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Shell writer targeting and protection
`global_config_write <repo_path> <namespace> <key> <json_value> [--shared | --claude-config-dir <dir>]` follows the target, lock order, malformed, missing-directory and `HOME` unset rules, keeps degrade-on-write (exit `0`) and prints the lines above. A value equal to what the target file holds writes nothing. `global_config_set_version` stays with the harness file, but must not overwrite a malformed one. `config_tier_write` passes through to the writer. No shell unset is added: there is no caller.
Relies on: [writes.md](../../specs/harness-neutral-global-config/writes.md)

### Step 2 — Tests
Extend the shell tests with a temporary `HOME`: targeting, explicit targets, lock order, malformed files on either side, reporting.

## Files to Change
- `arcanum/_lib/global_config.sh` — writer
- `arcanum/_lib/config_chain.sh` — comments/pass-through
- the existing shell tests of these libs and of callers whose expectations change

## Notes
- Released migration scripts are not edited.
- macOS bash 3.2 compatibility.
