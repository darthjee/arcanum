# Plan: Create the harness specialist agent

Issue: [1143-create-the-harness-specialist-agent.md](../../issues/1143-create-the-harness-specialist-agent.md)

## Overview
Add the `harness` specialist agent and record its ownership and handoff boundary in the rosters and project instructions. Documentation and configuration only; no runtime code.

## Context
Issue #1094 splits the multi-harness and Pi.dev parity spec into implementation work. The specialist must exist before foundation implementation starts. All touched files are cross-cutting, so no existing specialist owns the work.

Spec: [Port Arcanum to Multiple Agent Harnesses](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)
Spec revision: `sha256:03e2050c5c7c18e9cf0863a4ae5baf5a6b5d26b3fe77e43c20892503f9d8d3ec`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Define the agent and its commit identity
Create the agent definition with `name`, `description` and `tools: Read, Edit, Write, Bash` frontmatter, then scope, out-of-scope areas and coordination with the architect, covering the states before and after handoff (completion of #1145, including any sub-issues). Add `git.agents.harness`, reusing the `+backend` persona alias.
Relies on: [specs.md](../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#ownership), Ownership and Target Layout.

### Step 2 — Update the rosters and project instructions
Add `harness` with the same scope to the three rosters, and state the ownership and handoff boundary in the architect definition and the roster document.
Relies on: [specs.md](../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#ownership), Ownership.

## Files to Change
- `.claude/agents/harness.md` — new agent definition
- `.claude/configuration/arcanum-repo-config.json` — `git.agents.harness`
- `.claude/agents/architect.md` — specialist table and delegation text
- `AGENTS.md` — Agents table
- `docs/agents/architecture/agent-roster-and-delegation.md` — roster row, ownership, handoff boundary, commit identity

## Notes
- `adapters/` is not created here; `docs/agents/folder-structure.md` gets its entry with #1144.
- Check the frontmatter, that the three rosters agree, and that the repo config is valid JSON.
