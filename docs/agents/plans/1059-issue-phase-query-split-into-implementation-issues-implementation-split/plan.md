# Plan: Issue phase query: split into implementation issues (implementation-split)

Issue: [1059-issue-phase-query-split-into-implementation-issues-implementation-split.md](../../issues/1059-issue-phase-query-split-into-implementation-issues-implementation-split.md)

## Overview

Docs-only PR, run after the spec-driven split: set the spec hub's `Status` to `Implementing`, which closes #1059. The implementation issues themselves are created by `/arcanum-split-issue 1059`, not by this PR.

## Context

The hub is `Ready`. The split never commits, so this issue's own PR records the status change.

Spec: [Spec: Issue phase query](../../specs/issue-phase-query/specs.md)
Spec revision: `sha256:00c0c7c42968d8062af6245708dec0485db78762e8144c90e01f64f8dfafa3dd`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Check that the split has run

Confirm that #1059 has two implementation sub-issues, issue 2 blocked by issue 1, and that both block #1060. If it has no implementation sub-issues, stop and report a blocker: do not change any file and do not open a PR.

Relies on: [specs.md#parts](../../specs/issue-phase-query/specs.md#parts)

### Step 2 — Set the status

Set the hub's `Status` to `Implementing`, and the Status column of the "Issue phase query" row in `docs/agents/specs.md`. Change nothing else.

Relies on: [specs.md](../../specs/issue-phase-query/specs.md)

## Files to Change

- `docs/agents/specs/issue-phase-query/specs.md` — `Status: Ready` to `Implementing`
- `docs/agents/specs.md` — the hub's row, `Ready` to `Implementing`

## Notes

- Run `/arcanum-split-issue 1059` before implementing this plan.
- Owner: `architect`.
