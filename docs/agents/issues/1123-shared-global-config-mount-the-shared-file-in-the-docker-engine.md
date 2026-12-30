# Shared global config: mount the shared file in the Docker engine

**Spec hub:** [docs/agents/specs/harness-neutral-global-config/specs.md](docs/agents/specs/harness-neutral-global-config/specs.md)

## Context

Under the Docker engine, commands must see the shared global file as they do natively (#1109).

This issue implements part of the spec for #1113. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [Docker](docs/agents/specs/harness-neutral-global-config/runtime.md#docker)

## What needs to be done

- Mount each global file read-only, at its host path, only when it exists, for commands declaring `--needs=global-config`.
- Pass the host home as `ARCANUM_HOST_HOME`, forward it on nested calls, and refuse global writes from inside a container with a warning.
- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Acceptance criteria

- [ ] Both global files are mounted read-only when they exist, and only then.
- [ ] A global write inside a container is refused with a warning, never written to container-local storage.
- [ ] Specs cover each presence combination and unset `HOME`.

## Dependencies

Blocked by the global write targeting issue of this split.
