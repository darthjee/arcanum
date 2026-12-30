# Plan: Refine The Harness Layout Migration And Agent Ownership Design

Issue: [1099-refine-the-harness-layout-migration-and-agent-ownership-design.md](../../issues/1099-refine-the-harness-layout-migration-and-agent-ownership-design.md)

## Overview

Refine the multi-harness spec hub with a concrete canonical skill/adapters layout, safe migration and conflict rules, and an explicit agent ownership and implementation-order boundary. Keep the pipeline spec index synchronized, preserve the hub's complete Fold map, and move the hub through the documented `Drafting` → `Ready` lifecycle when this final enhancement is complete.

## Context

The current hub specifies one canonical source and adapters but does not name the canonical source directory or fully detail the user-conflict recovery and agent-issue dependency. The root-level layout and documentation decisions are cross-cutting `architect` work; no implementation specialist owns the changes in this issue.

Spec: [Port Arcanum to Multiple Agent Harnesses](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)
Spec revision: `sha256:247f12233378a38f04684ef96e9f4abce5ea42229ad9e7af4089879672c60cac`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Specify the canonical layout, migration, and ownership contracts

Update the hub to designate `skills/<skill-name>/` as the sole harness-neutral skill source and `adapters/<harness>/` as the home for manifests, adapter code, and adapter tests (initially Claude Code and Pi.dev). Make manifest source paths consistent with this layout; keep unrelated root areas in place and prohibit per-harness copies/runtime transformations of skill bodies. Define exact ownership: the architect owns the cross-harness layout and shared contract, existing content specialists retain leaf skill-content ownership, and the `harness` specialist owns adapter directories after handoff. State that the architect coordinates the foundation migration through completion. Specify idempotent fresh-install and upgrade behavior for Claude Code, git-clone, and Pi.dev installations; preserve user/unrelated files, remove only positively identified Arcanum-owned paths, and stop/report/retry safely on conflicts. Make the migration installation-level unless implementation proves a repo-local config migration is needed. Record that the dedicated harness-agent issue is created first and the foundation Epic depends on agent creation.

Relies on: [Key Decisions](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md#key-decisions), [Checked-in adapter manifest](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md#checked-in-adapter-manifest), and [Ownership](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md#ownership).

### Step 2 — Synchronize lifecycle metadata and validate completeness

Keep the hub's Fold map complete and consistent with the clarified layout and ownership destinations. While the enhancement is in progress, keep the hub and index status at `Drafting`; when this final enhancement's acceptance criteria are satisfied, set both the hub's `Status` and the matching row in `docs/agents/specs.md` to `Ready` in the same change. Check that every hub section other than the Fold map is covered by the map, all destination paths are valid `docs/agents/` paths, the new ownership/order and conflict behavior are explicit, and the issue acceptance criteria are met. Do not create the harness agent issue or foundation Epic here; the hub must specify that ordering for the later implementation split.

Relies on: [Fold map](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md#fold-map) and [Pipeline spec status lifecycle](docs/agents/specs.md#status).

## Files to Change

- `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` — clarify layout, migration/conflict behavior, ownership/order, lifecycle status, and complete Fold map.
- `docs/agents/specs.md` — keep the pipeline hub's status synchronized with the hub.
