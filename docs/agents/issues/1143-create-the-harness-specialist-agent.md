**Spec hub:** [docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)

## Context

Issue #1094 is splitting the finished multi-harness and Pi.dev parity spec into implementation work. This issue creates the specialist agent before any harness-specific implementation begins.

This issue implements part of the spec for #1094. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** Ownership

## What to do

- Add a `harness` specialist agent definition under `.claude/agents/`.
- Give the agent explicit ownership of `adapters/<harness>/` manifests, harness-specific adapters, and adapter tests.
- Define the handoff boundary: the architect owns the cross-harness schema and foundation coordination until handoff; existing specialists retain shared-skill and project-area ownership; the harness specialist owns harness-specific implementation after handoff.
- Update the agent roster, architect delegation documentation, and project instructions to name the harness specialist and this boundary.
- Preserve the existing persona and commit-attribution conventions.
- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Acceptance criteria

- `.claude/agents/harness.md` exists and clearly describes the harness specialist's ownership and handoff boundary.
- The agent roster and project documentation identify the harness specialist and no longer leave harness ownership ambiguous.
- The agent is usable before foundation implementation starts.
- Harness-specific files are assigned only to the harness specialist after handoff.

## Dependencies

Blocked by the spec-generation and spec-enhancement work that produced the Ready hub. No implementation issue blocks it.

## Implementation notes

### Files to change

- `.claude/agents/harness.md` (new), following the shape of the existing specialist definitions: `name` and `description` frontmatter, `tools: Read, Edit, Write, Bash`, then scope, out-of-scope areas and how to coordinate with the architect.
- `.claude/agents/architect.md`: specialist table and delegation text.
- `AGENTS.md`: the Agents table.
- `docs/agents/architecture/agent-roster-and-delegation.md`: roster row, ownership and handoff boundary, commit identity.
- `.claude/configuration/arcanum-repo-config.json`: a `git.agents.harness` entry reusing an existing persona alias.

### Ownership and handoff boundary

| Owner | Before handoff | After handoff |
| --- | --- | --- |
| `harness` | Writes `adapters/<harness>/` manifests, harness-specific adapter code and adapter tests, sharing responsibility with the architect | Sole owner of those files |
| `architect` | Cross-harness schema, capability contract, layout migration coordination, shared responsibility for the foundation (#1144) and initial Pi.dev parity (#1145) | Cross-harness schema, capability contract and cross-agent coordination |
| Existing specialists | Shared skill content and their current project areas | Unchanged |

The handoff happens when the initial Pi.dev parity migration (#1145) is complete.

### Edge cases

- `adapters/` does not exist yet. This issue records its ownership and does not create the folder.
- `.circleci/`, Makefile and Docker changes needed to run adapter tests stay with `infra`.
- `core/`, `shared/`, `cli/`, top-level mod folders and `SKILL.md` files stay with their current owners, even when the work is motivated by a harness.
- A Claude Code session started before this change is merged may not list the new agent; start the foundation work from a session that does.

### Verification

No runtime code changes, so no new automated tests. Check that the agent definition's frontmatter is valid, that the three rosters (`AGENTS.md`, `architect.md`, the architecture doc) name `harness` with the same scope, and that the repo config is still valid JSON.

## Autonomous decisions

- **Scope boundaries:** In scope are the agent definition, the rosters, the delegation documentation and the commit identity entry. Creating `adapters/`, manifests, schema or adapter code is out of scope and belongs to #1144 and #1145.
- **Alternative solutions:** A dedicated `harness` specialist, rather than widening an existing specialist or leaving adapters to the architect (the hub's Ownership section requires it).
- **Handoff point:** Completion of the initial Pi.dev parity migration (#1145). Until then `harness` writes adapter files and shares responsibility for them with the architect, who coordinates the dispatch (the hub and #1094 share responsibility through that migration).
- **Edge cases:** As listed under Edge cases above (assumption: smallest reading of the hub's ownership rules).
- **Backward compatibility:** No existing agent loses a current area and no skill behavior changes, since `adapters/` is new.
- **Testing strategy:** Manual consistency and validity checks only (assumption: the change is documentation and configuration).
- **Performance & security considerations:** The agent gets the same tool set as the other specialists, `Read, Edit, Write, Bash` without `Agent` (existing convention).
- **Migration needed?:** Not applicable (a new optional `git.agents` entry changes no config shape, and nothing is installed into target repos).
- **Script-driven interaction?:** Not applicable (no skill prompts or script sequences change).
- **New root-level folder?:** `adapters/<harness>/` is owned by `harness` after handoff; cross-harness files not specific to one harness stay with the architect (hub Ownership section).
- **Commit identity:** `git.agents.harness` reuses the `+backend` persona alias, shared with `node` and `scripter` (assumption: adapter code is closest to that persona, and the roster doc says new agents reuse an existing alias).
- **Fold map:** This issue updates the roster documentation for the Ownership unit only; folding the other hub units is left to #1095.
- **Handoff wording:** The agent definition and rosters describe both the before and after states, keyed to completion of the initial Pi.dev parity migration (#1145, including any sub-issues it is split into), so the handoff itself needs no further roster change (assumption: smallest way to state the boundary once).
- **Other documentation:** `docs/agents/folder-structure.md` and the other existing specialist definitions are not changed; an `adapters/` folder entry belongs to the change that creates the folder, in #1144 (assumption: smallest scope).
