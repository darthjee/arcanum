# node Plan: Shared global config: mount the shared file in the Docker engine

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

### Step 1 — Report the container refusal
`reportGlobalWrite` prints the contract line for `skipped: 'container'`; check `core/` global-tier callers (toggles, unset paths) handle that result and that no core path writes a global file around `GlobalConfigWriter`.

### Step 2 — Docker dispatch specs
Cover in `core/spec/` each presence combination of the two files, unset `HOME` (with and without `CLAUDE_CONFIG_DIR`), `ARCANUM_HOST_HOME` passing and nested forwarding, and a refused write. Depends on the scripter and shared changes.
Relies on: [runtime.md#docker](../../specs/harness-neutral-global-config/runtime.md#docker)

## Files to Change
- `core/lib/utils/config/`
- `core/spec/`

## CI Checks
- `core`: `yarn test` and `yarn lint` (see root `Makefile` `core-*` targets)
