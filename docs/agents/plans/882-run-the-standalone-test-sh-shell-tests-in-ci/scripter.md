# Scripter Plan: Run the standalone test_*.sh shell tests in CI

Main plan: [plan.md](plan.md)

## Shared contracts

Both tests you fix must meet the **test contract** in [plan.md](plan.md#shared-contracts). They are run as `bash <path>` from the repo root with stdin closed, inside `darthjee/circleci_node:0.2.1` as root, with an `https://` origin, and must exit 0. They must also pass on a developer machine whose origin uses any common form (`git@host:owner/repo.git`, `ssh://git@host[:port]/owner/repo.git`, `https://host/owner/repo(.git)`).

## Implementation Steps

### Step 1 — Fix the stale fixture in `test_run_update_install_cli.sh`

The fixture install copies a fixed `LIB_FILES` list from `arcanum/_lib`. `config_chain.sh` now also sources `key_registry.sh` (line 19), which is not in the list, so every case fails with `key_registry.sh: No such file or directory`. Add `key_registry.sh` to `LIB_FILES`, then check every `source` in the copied files (`engine_dispatch.sh`, `engine_dispatch_docker.sh`, `config_chain.sh`, `repo_config.sh`, `global_config.sh`, `lock.sh`, `key_registry.sh` and anything they pull in) and add any other missing dependency. Run the test and confirm it passes. Add a header-comment note that `LIB_FILES` must track the `source` closure of `engine_dispatch.sh`.

### Step 2 — Accept `ssh://` origins in `test_origin_resolution.sh`

The expected-value block (around lines 35–46) only understands `git@…:owner/repo(.git)` and `http(s)://host/owner/repo(.git)`. It fails with "unrecognized origin format" on `ssh://git@ssh.github.com:443/darthjee/arcanum.git`. Add an `^ssh://` branch that strips the scheme, any `user@`, host and optional `:port`, and the `.git` suffix, leaving `owner/repo`. If `arcanum/_lib/origin.sh` already exposes a parser for these forms, reuse it instead of duplicating logic. Run the test locally (ssh origin) and with a temporary `https://` origin (e.g. on a clone) and confirm both pass.

## Files to Change

- `arcanum-update/scripts/test_run_update_install_cli.sh` — complete `LIB_FILES`, header note.
- `arcanum/_lib/test_origin_resolution.sh` — `ssh://` origin parsing.

## CI Checks

- repo root: `bash arcanum-update/scripts/test_run_update_install_cli.sh` and `bash arcanum/_lib/test_origin_resolution.sh` (CI job: `shell-tests`, once infra's job lands).
- `shellcheck` on both files (available locally and in the CI image).
