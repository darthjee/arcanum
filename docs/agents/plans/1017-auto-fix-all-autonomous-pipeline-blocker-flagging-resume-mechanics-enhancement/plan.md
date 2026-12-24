# Plan: Auto-fix-all autonomous pipeline: blocker flagging & resume mechanics (enhancement)

Issue: [1017-auto-fix-all-autonomous-pipeline-blocker-flagging-resume-mechanics-enhancement.md](../../issues/1017-auto-fix-all-autonomous-pipeline-blocker-flagging-resume-mechanics-enhancement.md)

## Overview
Write the issue's decisions into the spec. This is a documentation-only change inside `docs/agents/specs/auto-fix-all-autonomous-pipeline/`; no code, script or migration is implemented here.

## Context
This is the last spec enhancement of #1014 (#1016 is closed), so the hub moves to `Ready`.

Spec: [Spec: Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:b557e14c2ce267f9b80bb94989cefb7581912a9c17b1aff060f58e766306e940`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Rewrite the blocker handling part
Replace the placeholder note and "Open questions" in `blocker-handling.md` with the issue's "Decisions": which stops are flagged and skipped, the `Needs Input` label and `OUTCOME=needs-input`, the `## Blocking questions` section and its writer script, re-queuing and resume, queue mechanics, migration and testing. Cite pending migrations per "Referencing pending migrations" in `docs/agents/architecture/per-repo-migrations.md`, without assigning numbers.

Relies on: [blocker-handling.md](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md), [autonomous-flow.md](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#what-counts-as-a-genuine-blocker)

### Step 2 — Align the rest of the hub
In `autonomous-flow.md`, make the wrappers end with `OUTCOME=needs-input` instead of `OUTCOME=blocked`, and remove the "final names are aligned with" wording. In `specs.md`, set `Status` to `Ready`; check that `Scope` still describes both parts and that the `## Fold map` covers every part and section (destinations unchanged).

Relies on: [specs.md](../../specs/auto-fix-all-autonomous-pipeline/specs.md), [autonomous-flow.md](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#wrapper-design)

## Files to Change
- `docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md` — the refined design
- `docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md` — outcome name
- `docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md` — `Status: Ready`

## Notes
- The CI checks in `.circleci/` do not cover these Markdown files beyond the usual pipeline; no local command is required.
- "Closed PR: flag and skip" changes today's behavior of asking to reimplement or skip; it applies to `auto-fix-all` only.
