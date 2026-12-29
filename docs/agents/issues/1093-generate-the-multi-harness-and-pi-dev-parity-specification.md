# Issue: Generate the multi-harness and Pi.dev parity specification

**Spec hub:** [docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)

## Description
Arcanum currently assumes Claude Code across its skills, orchestration, installation, and documentation. This issue defines the architecture and boundaries before implementation by generating a formal multi-harness specification. It covers a canonical skill source with harness-specific adapters for Claude Code preservation and later Pi.dev parity, but it does not implement the migration or create implementation Epics.

## Problem
A direct implementation of multiple harnesses without a stable capability contract and explicit migration boundaries could copy skill bodies, silently degrade behavior, or make Claude Code and Pi.dev semantics drift. The work also needs a clear dependency between foundation work and Pi.dev support.

## Expected Behavior
The specification must be implementation-ready: it defines the canonical-source/adapter layout, capability vocabulary and status model, migration and installation rules, security boundaries, ownership, verification, and the sequential Epic boundaries. The hub must exist at the pointer path, be marked Drafting until its formal enhancements close, and point at the fold issue. Claude Code behavior remains preserved; unsupported or unproven Pi.dev behavior is treated as a blocker rather than as parity.

## Solution
Create the spec hub and supporting parts at the declared pointer. Define the adapter manifest and capability contract, including native/emulated/unsupported states, capability-dependent step checks, least-privilege permissions, handoff restrictions, and a conformance matrix. Establish the first multi-harness foundation Epic and the blocked second Pi.dev feature-parity Epic. Record the temporary shared architect/harness ownership, the later specialist handoff, migration and update expectations, and the fold map.

## Benefits
- Gives both implementation Epics precise scope and acceptance criteria.
- Prevents harness-specific skill copies and runtime transformations.
- Makes unsupported behavior explicit and prevents false parity claims.
- Preserves current Claude Code behavior while sequencing Pi.dev support safely.
- Provides a durable basis for repeatable conformance, installer, and smoke testing.
