# Plan: Record infra as the owner of scripts/release* in the agent docs

Issue: [1052-record-infra-as-the-owner-of-scripts-release-in-the-agent-docs.md](../../issues/1052-record-infra-as-the-owner-of-scripts-release-in-the-agent-docs.md)

## Overview
Add the release script, its parts and its tests to `infra`'s documented scope. Documentation only.

## Context
Epic #1039 decided that `infra` owns `scripts/release*`, but no agent doc says so. These files are all agent definitions or project docs, which the `architect` owns, so there is no specialist split.

## Implementation Steps

### Step 1 — Update the agent definition
In `.claude/agents/infra.md`, add `scripts/release.sh`, `scripts/release/`, `scripts/test_release_*.sh` and `scripts/release_test_fixture.sh` to "Your scope", and mention the release script in the frontmatter `description` so release tasks are routed to `infra`.

### Step 2 — Update the rosters
Extend the `infra` row with the same ownership in `AGENTS.md`, `.claude/agents/architect.md` and `docs/agents/architecture/agent-roster-and-delegation.md`.

## Files to Change
- `.claude/agents/infra.md` — scope section and frontmatter description
- `AGENTS.md` — `infra` row of the agent table
- `.claude/agents/architect.md` — `infra` row of the specialist agents table
- `docs/agents/architecture/agent-roster-and-delegation.md` — `infra` row of the roster table

## Notes
- `agent-roster-and-delegation.md` is not named in the issue; it is included so the rosters stay consistent.
- The `infra` row in `.claude/agents/architect.md` also omits the `shell-tests` job and `scripts/run_shell_tests.sh`. That is outside this issue.
