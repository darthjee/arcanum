# Scripter Plan: Spec-first split flow: split reentrancy (spec-driven implementation split)

Main plan: [plan.md](plan.md)

Spec: [Spec-first split flow](../../specs/spec-first-split-flow/specs.md)
The spec wins on technical detail; the issue on scope.

## Shared contracts

You produce the two shims, `arcanum-split-issue/scripts/spec_split_mode.sh` and `arcanum-split-issue/scripts/spec_coverage.sh`. They dispatch to the native commands `arcanum-split-issue-spec-split-mode` and `arcanum-split-issue-spec-coverage` (see [plan.md](plan.md#shims)). The node agent's routing specs exercise them. The skill-writer calls them with the usages in plan.md.

## Implementation Steps

### Step 1 — Add the two shims
Copy `arcanum-split-issue/scripts/spec_flow_link.sh`'s shape exactly:
- the header comment, describing the command, its subcommands and output contract, and that it is native-only with status `docker`;
- the `REPO_PATH` check with exit 2;
- `engine_dispatch "$REPO_PATH" <command> "" --native-only --needs=global-config,gh HOME -- "$@"`.

Usage lines:
- `spec_split_mode.sh <repo_path> <id> detect|gate|set <normal|normal_pointer>|hint`
- `spec_coverage.sh <repo_path> <id> units|cover <unit> <title>|waive <unit> <reason>|uncover <unit>|check|table <parent_draft>|resolve <draft_file>:<new_id>...`

Make both executable. Shellcheck clean.

Relies on: [reentrancy.md#trust-boundaries](../../specs/spec-first-split-flow/reentrancy.md#trust-boundaries) (no parsing in the shim; all validation is native).

### Step 2 — Register the entrypoints and document them
- Add both commands to `arcanum/_lib/migration-status.json` with status `docker`, matching the `arcanum-split-issue-spec-flow-link` entry.
- Add their rows to `docs/agents/architecture/entrypoint-migration-status.md`.
- Extend the spec-flow sentence in `docs/agents/architecture/script-engine.md` (changed by #960) to name the two new native-only shims.

## Files to Change
- `arcanum-split-issue/scripts/spec_split_mode.sh` — new shim.
- `arcanum-split-issue/scripts/spec_coverage.sh` — new shim.
- `arcanum/_lib/migration-status.json` — two entries.
- `docs/agents/architecture/entrypoint-migration-status.md` — two rows.
- `docs/agents/architecture/script-engine.md` — mention the new shims.

## CI Checks
- `core`: `yarn test` (CI job: `test`). The routing specs run the shims.
- `core`: `yarn lint` (CI job: `checks`).

## Notes
- No shell twin (`*_shell.sh`) is written. Both commands are native-only, like the `spec_flow_*` trio.
