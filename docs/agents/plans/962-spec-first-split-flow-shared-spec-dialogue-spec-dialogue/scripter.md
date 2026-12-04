# Scripter Plan: Spec-first split flow: shared spec dialogue (spec_dialogue)

Main plan: [plan.md](plan.md)

## Shared contracts

- **Produce:** the shim `arcanum/_lib/spec_dialogue.sh` and `"spec-dialogue": "host-only"` in `arcanum/_lib/migration-status.json`.
- **Rely on:** node's `spec-dialogue` registry entry, flags, output and exit codes from [plan.md → Shared contracts](plan.md#shared-contracts). The shim passes stdout and every exit code (`0`, `1`, `2`, `3`, `4`, `130`) through unchanged.

## Implementation Steps

### Step 1 — Shim, status and routing spec
- Write `arcanum/_lib/spec_dialogue.sh`, modelled on `arcanum/_lib/spec_resolve.sh`:
  - header comment: native-only, `host-only` because it needs `/dev/tty`, and the usage line;
  - check that `<repo_path>` and `<issue_id>` are present;
  - `engine_dispatch "$REPO_PATH" spec-dialogue "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"`.
- Confirm that `engine_dispatch` gives a `host-only` command the real `/dev/tty`, as `next_step_prompt.sh` does.
- Add `"spec-dialogue": "host-only"` to `arcanum/_lib/migration-status.json`.
- Add a bin-level routing spec, `core/spec/bin/specDialogueEngineDispatch_spec.js`, modelled on `specResolveEngineDispatch_spec.js` and `issueBodyPushEngineDispatch_spec.js`. It checks that the shim routes to native on the host under every `engine.mode`, with no docker warning since the command is host-only, and that exit codes pass through.

### Step 2 — Docs
- `docs/agents/architecture/script-engine.md`: add `spec-dialogue` (#962, shim `arcanum/_lib/spec_dialogue.sh`) to the native-only commands list, next to `spec-resolve` and `issue-body-push`.
- `docs/agents/architecture/entrypoint-migration-status.md`: add the row `| \`spec-dialogue\` | \`host-only\` | #962 |`.

## Files to Change
- `arcanum/_lib/spec_dialogue.sh` — new: the shim.
- `arcanum/_lib/migration-status.json` — the `spec-dialogue` status.
- `core/spec/bin/specDialogueEngineDispatch_spec.js` — new: the routing spec.
- `docs/agents/architecture/script-engine.md` — the native-only list.
- `docs/agents/architecture/entrypoint-migration-status.md` — the new row.

## CI Checks
- `core`: `make core-test` (CI job: `core`), for the bin routing spec.
- `shellcheck arcanum/_lib/spec_dialogue.sh`, if the repo's lint job runs it.
