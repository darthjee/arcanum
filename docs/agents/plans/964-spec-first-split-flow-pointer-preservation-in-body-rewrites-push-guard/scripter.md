# Scripter Plan: Spec-first split flow: pointer preservation in body rewrites (push guard)

Main plan: [plan.md](plan.md)

## Shared contracts

Produces the shim `arcanum/_lib/issue_body_push.sh` and the `"issue-body-push": "native"` migration-status entry, as defined in [plan.md](plan.md#shared-contracts). Relies on the node agent's `issue-body-push` native command.

## Implementation Steps

### Step 1 — Native-only shim
Create `arcanum/_lib/issue_body_push.sh`, a copy of `arcanum/_lib/spec_resolve.sh`'s shape:

- Header comment: what it does (guarded issue-body push, link `docs/agents/specs/spec-first-split-flow/guard.md`), native-only note, the `--needs` rationale (`gh` token for the REST fetch/PATCH, `global-config`, `gitconfig` for origin resolution), the `--path-arg=3:ro` rationale (the body file may live in the scratchpad or `/tmp`), usage line and the output/exit contract.
- Validate `<repo_path>`, `<id>` and `<body_file>` are non-empty, else print `Usage: $0 <repo_path> <id> <body_file> [--title <title>] [--allow-pointer-change]` and exit 1.
- `shift` the repo path, then `engine_dispatch "$REPO_PATH" issue-body-push "" --native-only --needs=global-config,gitconfig,gh --path-arg=3:ro HOME -- "$REPO_PATH" "$@"`.
- `chmod +x`; shellcheck clean.

### Step 2 — Status map and docs
- Add `"issue-body-push": "native"` to `arcanum/_lib/migration-status.json` (alphabetical).
- Regenerate `docs/agents/architecture/entrypoint-migration-status.md` with `scripts/generate_entrypoint_migration_status.sh` (the row should cite #964).
- In `docs/agents/architecture/script-engine.md`'s "Native-only entrypoints" paragraph, append the shared `issue-body-push` command (#964, shim `arcanum/_lib/issue_body_push.sh`).

## Files to Change
- `arcanum/_lib/issue_body_push.sh` — new shim.
- `arcanum/_lib/migration-status.json` — new entry.
- `docs/agents/architecture/entrypoint-migration-status.md` — regenerated.
- `docs/agents/architecture/script-engine.md` — native-only list.

## CI Checks
- `core`: `make core-test` runs the node agent's `issueBodyPushEngineDispatch_spec.js` against this shim.

## Notes
- No shell twin, no parity spec: native-only, like `spec-resolve`.
