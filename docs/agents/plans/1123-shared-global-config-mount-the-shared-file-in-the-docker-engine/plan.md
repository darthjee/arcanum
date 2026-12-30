# Plan: Shared global config: mount the shared file in the Docker engine

Issue: [1123-shared-global-config-mount-the-shared-file-in-the-docker-engine.md](../../issues/1123-shared-global-config-mount-the-shared-file-in-the-docker-engine.md)

## Overview
Docker dispatch mounts both global files read-only and passes the host home as `ARCANUM_HOST_HOME`; shell and JavaScript resolve the shared file from it inside a container and refuse global writes there. The architect updates `docs/agents/architecture/docker-engine.md`.
Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Agents involved

- [shared](shared.md)
- [scripter](scripter.md)
- [node](node.md)

## Shared contracts

- `ARCANUM_IN_DOCKER=1` means "inside a container".
- `ARCANUM_HOST_HOME`: the host `HOME`, set by dispatch for `--needs=global-config` calls only when `HOME` is non-empty, and part of the container infrastructure env forwarded on nested calls.
- Inside a container the shared file is `$ARCANUM_HOST_HOME/.arcanum/config.json` (unresolved when unset or empty; the container `HOME` is never used). The harness directory is `CLAUDE_CONFIG_DIR` only (unresolved when unset). Outside a container nothing changes, and `ARCANUM_HOST_HOME` is ignored.
- Inside a container every global write (set, update, unset, version pointer, explicit or default target) writes nothing, creates nothing (no directory, lock or tmp file), and still exits 0, with this stderr line: `Warning: global config files are read-only inside a container — '<namespace>.<key>' was not written.`
- JavaScript result shape for a refused container write: the usual writer result with `changed: false`, `file: null` and `skipped: 'container'`; `mutate` is not called.
