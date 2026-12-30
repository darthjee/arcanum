# Plan: Generate the shared global config specification

Issue: [1110-generate-the-shared-global-config-specification.md](../../issues/1110-generate-the-shared-global-config-specification.md)

## Overview
The spec hub and its four parts already exist on `main` as outlines (issue #1115). This plan turns them into the generated spec: every decision of #1109 written down in the right part, checked against the current code, with the open questions listed for the enhancement issues, and a Fold map that passes the coverage rules.

## Context
The work is documentation only, under `docs/agents/`, so the architect owns it and no specialist agent is involved. The hub, the parts, `Status: Drafting`, `**Folded by:** #1114` and the index row are already in place.

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:3fbdc3e4b26b9e442b39b428b2839873ad140813e0325c8fbed3a6742ea8a984`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Complete the four parts
Extend each part with a "Current behaviour" section taken from the code, the decisions agreed in #1109 that the outline lacks, and an "Open points" section naming the enhancement issue that owns each one (#1111 for writes and CLI, #1112 for migrations, Docker and version skew). No new decisions are taken here.
Relies on: [resolution.md](../../specs/harness-neutral-global-config/resolution.md), [writes.md](../../specs/harness-neutral-global-config/writes.md), [cli.md](../../specs/harness-neutral-global-config/cli.md), [runtime.md](../../specs/harness-neutral-global-config/runtime.md)

### Step 2 — Fix and refine the hub
Add the #1109 points missing from the hub (backward compatibility, the harness-directory rule, open points). Fix the Fold map: hub rows are written as `hub: ...` without backticks (backticked, they parse as a part name, so the hub sections count as unmapped), and destinations name the existing `docs/agents` files. Keep `Status: Drafting`.
Relies on: [specs.md](../../specs/harness-neutral-global-config/specs.md#fold-map)

## Files to Change
- `docs/agents/specs/harness-neutral-global-config/resolution.md` — current behaviour, edge cases, open points.
- `docs/agents/specs/harness-neutral-global-config/writes.md` — current writer behaviour and gaps, open points.
- `docs/agents/specs/harness-neutral-global-config/cli.md` — current CLI behaviour, open points.
- `docs/agents/specs/harness-neutral-global-config/runtime.md` — current migration and Docker behaviour, open points.
- `docs/agents/specs/harness-neutral-global-config/specs.md` — missing decisions, Fold map.

## Notes
- No code changes, so no CI job depends on a local command.
