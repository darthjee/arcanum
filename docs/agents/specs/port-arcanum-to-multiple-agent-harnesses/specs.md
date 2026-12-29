# Port Arcanum to Multiple Agent Harnesses

- **Status:** Ready
- **Origin:** #1092
- **Folded by:** #1095

## Goal

Establish a harness-agnostic architecture for Arcanum based on one canonical skill source with thin per-harness adapters. This migration preserves current Claude Code behavior and brings Pi.dev to feature parity with Claude Code. The adapter contract is designed to admit future harnesses, while other harness adapters remain deferred.

## Scope and Epic Boundaries

Implementation is split into two sequential Epics:

1. **Multi-harness foundation Epic (first):** Includes all work needed to enable multiple harnesses — harness-agnostic skill core, adapter/capability contract, repository layout and migration, installer/update behavior, and preservation of existing Claude Code behavior.
2. **Pi.dev feature-parity Epic (second):** Covers discovery and invocation, subagents, context handoff/clearing, unattended loops, permissions, configuration resolution, installation/update, and the validation/documentation needed for parity with Claude Code.

**Dependency:** The Pi.dev feature-parity Epic is blocked by the multi-harness foundation Epic. Pi.dev is a later validation of the completed foundation, not parallel foundation work.

## Key Decisions

- **Architecture alternative:** Keep one canonical skill source with thin per-harness adapters. Reject per-harness skill copies because they drift. Design the adapter contract to admit future harnesses, but implement only Claude Code preservation and Pi.dev support in this migration; defer other adapters.
- **Capability gaps and edge cases:** Map every current Claude Code capability to its Pi.dev equivalent. The adapter must preserve the behavior or emulate the missing host primitive; do not silently degrade and still claim parity. Treat unsupported behavior as a blocker to declaring Pi.dev support complete. Cover interactive and headless use, absent host capabilities, repeat installs/updates, and conflicts with pre-existing user files.
- **Verification:** Define a capability-by-capability conformance matrix. Test Claude Code regressions, Pi.dev discovery/invocation and orchestration, and installer/update behavior for fresh and existing installs. Require repeatable/idempotent migration checks and a Pi.dev smoke test against the supported Pi version.
- **Security and performance:** Preserve least privilege and each harness's permission controls; an adapter may narrow permissions but must not broaden them to emulate parity. Restrict handoff to Arcanum skills. Avoid per-harness copies or runtime transformations of shared skill bodies.
- **Migration:** Handle layout and installation migration in the installer/updater, including existing Claude installs, git-clone installs, and existing Pi skill installs. Make migration idempotent and non-destructive: preserve or report user-owned conflicts rather than overwriting them. This is an installation migration, not a per-repository config migration unless the design proves a repo-local config shape must change.
- **Script-driven interaction:** Keep install/update decisions in deterministic scripts with explicit harness selection and safe non-interactive behavior; do not put multi-step selection logic in skill prose. Preserve the project's TTY-first interaction convention where prompts are needed.

## Ownership

- **New `harness` specialist agent:** Created in a dedicated implementation issue during the later spec-driven split (not during spec generation). Owns harness-specific adapters after the migration handoff.
- **`architect` shared responsibility:** Shares responsibility with `harness` through completion of the multi-harness foundation and initial Pi.dev parity migration, coordinating layout migration and cross-agent changes, then hands off harness-specific adapters.
- **Existing specialists:** Retain ownership of shared skill content by type.
- **Documentation and roster:** Update the agent roster and project instructions for the new layout and ownership.

## Open Points

Detailed technical design and any split into part files remain open for #1093 / #1094:

- Exact adapter contract schema and capability definitions.
- Final top-level folder layout for harness adapters.
- Supported Pi version pin for conformance and smoke testing.
- Per-capability conformance checklist and regression matrix details.

## Fold map

| Part / section | Destination |
| --- | --- |
| hub: Goal, Scope and Epic Boundaries | `drop` (tracking/planning context superseded by implementation) |
| hub: Key Decisions | `docs/agents/architecture/overview-and-layout.md` and `docs/agents/architecture/install-and-release.md` (update with durable multi-harness architecture and installer decisions) |
| hub: Ownership | `docs/agents/architecture/agent-roster-and-delegation.md` (record `harness` specialist ownership and handoff) |
| hub: Open Points | `drop` (resolved before or during implementation) |
