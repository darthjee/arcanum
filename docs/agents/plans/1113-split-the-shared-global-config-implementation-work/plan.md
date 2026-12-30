# Plan: Split the shared global config implementation work

Issue: [1113-split-the-shared-global-config-implementation-work.md](../../issues/1113-split-the-shared-global-config-implementation-work.md)

## Overview

Run the spec-driven split of this issue, then mark the spec hub as `Implementing` in a documentation-only PR.

## Context

The spec of #1109 is finished (hub `Status` is `Ready`, no open enhancement issue). No implementation issue exists yet.

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:d0efb420c17a4874c68865c8647a1617d0a3480ff3eb9e1d5854d633dc01bcaf`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Spec-driven split
Run `/arcanum-split-issue 1113`, covering every unit of the hub's Fold map with implementation issues only, with no waiver. It must run before the status change: the PR closes this issue, and the split never commits.
Relies on: every part listed in the [hub](../../specs/harness-neutral-global-config/specs.md)'s `## Parts`.

### Step 2 — Set the status to Implementing
Change `Ready` to `Implementing` in the hub and in the spec's row of the index.
Relies on: the `Status` rules in [specs.md](../../specs.md#status).

## Files to Change
- `docs/agents/specs/harness-neutral-global-config/specs.md` — `Status` to `Implementing`
- `docs/agents/specs.md` — the row's Status column to `Implementing`

## Notes
- Both steps belong to the architect; no specialist has work.
