# Plan: Fold the shared global config specification into project documentation

Issue: [1114-fold-the-shared-global-config-specification-into-project-documentation.md](../../issues/1114-fold-the-shared-global-config-specification-into-project-documentation.md)

## Overview
Carry out the hub's Fold map: write the durable content into the destination docs under `docs/agents/architecture/`, each section with its provenance footer, then remove the spec and its index row. Documentation only, owned by `architect`.

## Context
The implementation issues already documented most of the behaviour, so the fold completes what is missing, corrects what is stale, and adds the footers. Where the spec and the code differ, the docs follow the code.

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Write the destinations
The `spec_fold_check` preflight already passed. Write every destination of the Fold map, with one footer per section that receives content.
Relies on: the hub's [Key Decisions](../../specs/harness-neutral-global-config/specs.md#key-decisions) and [Fold map](../../specs/harness-neutral-global-config/specs.md#fold-map), [resolution.md](../../specs/harness-neutral-global-config/resolution.md), [writes.md](../../specs/harness-neutral-global-config/writes.md), [cli.md](../../specs/harness-neutral-global-config/cli.md), [runtime.md](../../specs/harness-neutral-global-config/runtime.md)

### Step 2 — Remove the spec and verify
Delete the topic directory and its `docs/agents/specs.md` row, fix any remaining link to it, and run `spec_fold_check --verify`.

## Files to Change
- `docs/agents/architecture/shared-state-and-configuration.md` — the shared global file: resolution, writes, decisions, rejected alternatives, constraints
- `docs/agents/architecture/arcanum-cli.md` — the CLI contract for the two global files
- `docs/agents/architecture/arcanum-cli/targeting.md` — version skew
- `docs/agents/architecture/per-repo-migrations.md` — migration pointers
- `docs/agents/architecture/docker-engine.md` — Docker mounts
- `docs/agents/specs/harness-neutral-global-config/` — removed
- `docs/agents/specs.md` — row removed

## Notes
- Historical issues and plans are not edited.
