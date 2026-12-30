# Plan: Refine global config migrations, Docker mount and version skew

Issue: [1112-refine-global-config-migrations-docker-mount-and-version-skew.md](../../issues/1112-refine-global-config-migrations-docker-mount-and-version-skew.md)

## Overview

Refine the runtime part of the shared global config spec and close the enhancement phase. Documentation only, owned by the architect.

## Context

#1112 is the last spec enhancement of #1109, so the hub moves to `Ready`.

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:2388f632e91785d70cfd5f888316766e6bd75448f0e00f96e3b2a935c09b8b6a`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 - Refine runtime.md

Settle the open points: how a migration targets the shared file, which pointer and file global migrations use, the no-harness-folder behaviour, the refused-write rule, the Docker mounts, and version skew for new and older CLIs and installs.

Relies on: [runtime.md](../../specs/harness-neutral-global-config/runtime.md), [writes.md](../../specs/harness-neutral-global-config/writes.md#reporting)

### Step 2 - Keep the spec consistent and mark it Ready

Update the hub (key decisions, open points, fold map, status), the cross-references in cli.md and writes.md, and the spec index row.

Relies on: [specs.md](../../specs/harness-neutral-global-config/specs.md)

## Files to Change

- `docs/agents/specs/harness-neutral-global-config/runtime.md` - refined decisions.
- `docs/agents/specs/harness-neutral-global-config/specs.md` - status, decisions, open points, fold map.
- `docs/agents/specs/harness-neutral-global-config/cli.md` - version skew cross-references.
- `docs/agents/specs/harness-neutral-global-config/writes.md` - refused-write cross-reference.
- `docs/agents/specs.md` - row status.
