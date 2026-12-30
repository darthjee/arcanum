# scripter Plan: Shared global config: mount the shared file in the Docker engine

Main plan: [plan.md](plan.md)

## Shared contracts

- `ARCANUM_IN_DOCKER=1` means "inside a container".
- `ARCANUM_HOST_HOME`: the host `HOME`, set by dispatch for `--needs=global-config` calls only when `HOME` is non-empty, and part of the container infrastructure env forwarded on nested calls.
- Inside a container the shared file is `$ARCANUM_HOST_HOME/.arcanum/config.json` (unresolved when unset or empty; the container `HOME` is never used). The harness directory is `CLAUDE_CONFIG_DIR` only (unresolved when unset). Outside a container nothing changes, and `ARCANUM_HOST_HOME` is ignored.
- Inside a container every global write (set, update, unset, version pointer, explicit or default target) writes nothing, creates nothing (no directory, lock or tmp file), and still exits 0, with this stderr line: `Warning: global config files are read-only inside a container — '<namespace>.<key>' was not written.`
- JavaScript result shape for a refused container write: the usual writer result with `changed: false`, `file: null` and `skipped: 'container'`; `mutate` is not called.

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Dispatch mounts and env
In `engine_dispatch_docker.sh`, under `global-config`: mount each of the two files read-only at its host path only when it is a file, independently; set `ARCANUM_HOST_HOME` only when `HOME` is non-empty; with `CLAUDE_CONFIG_DIR` and `HOME` both empty leave `CLAUDE_CONFIG_DIR` unset (no `/.claude`). Add `ARCANUM_HOST_HOME` to the infrastructure env list. Keep bash 3.2 compatibility.
Relies on: [runtime.md#docker](../../specs/harness-neutral-global-config/runtime.md#docker)

### Step 2 — Shell reader and writer
`global_config.sh` resolves per the contracts and refuses `global_config_write` and `global_config_set_version` inside a container. Add standalone tests.

## Files to Change
- `arcanum/_lib/engine_dispatch_docker.sh`, `arcanum/_lib/global_config.sh`
- `arcanum/_lib/test_global_config.sh`, `arcanum/_lib/test_engine_dispatch.sh`

## CI Checks
- `.`: `make shell-test` (CI job: `shell-tests`)
