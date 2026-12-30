# Plan: Refine global config write targeting and CLI behaviour

Issue: [1111-refine-global-config-write-targeting-and-cli-behaviour.md](../../issues/1111-refine-global-config-write-targeting-and-cli-behaviour.md)

## Overview
Docs-only refinement of the shared global config spec: settle every open point owned by this issue in `writes.md` and `cli.md`, and keep the rest of the hub consistent.

## Context
The architect owns `docs/agents/`, so no specialist is involved.

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:7b9c3d3f77534696ab7bb0b3a0672302a01c82e52dcd30d0fdd46c287e39ce9a`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 - Refine writes.md and cli.md
Turn each open point into a decision, checked against the current shell, JavaScript and CLI code: what "defines" a key, lock order, explicit targeting, read-modify-write, a missing harness directory, unset reporting, malformed files, source naming, output shapes and targeting the shared file.
Relies on: [writes.md](../../specs/harness-neutral-global-config/writes.md), [cli.md](../../specs/harness-neutral-global-config/cli.md)

### Step 2 - Keep the hub consistent
Update Key Decisions, Open points and the Fold map in the hub, close the source-naming open point in `resolution.md`, and record anything handed to #1112 in `runtime.md`. Leave Status as Drafting, since #1112 is still open.
Relies on: [specs.md](../../specs/harness-neutral-global-config/specs.md)

## Files to Change
- `docs/agents/specs/harness-neutral-global-config/writes.md` - targeting, unset, locking and malformed-file decisions
- `docs/agents/specs/harness-neutral-global-config/cli.md` - per-subcommand behaviour and output
- `docs/agents/specs/harness-neutral-global-config/specs.md` - key decisions, open points, fold map
- `docs/agents/specs/harness-neutral-global-config/resolution.md` - source naming
- `docs/agents/specs/harness-neutral-global-config/runtime.md` - hand-off to #1112
