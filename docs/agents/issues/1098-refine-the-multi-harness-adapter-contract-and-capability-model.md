# Issue: Refine the multi-harness adapter contract and capability model

**Spec hub:** [docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)

## Description
Issue #1098 resolves the shared architecture open point introduced by #1092 and first scoped by #1093. It defines how canonical Arcanum skills stay harness-independent while thin adapters provide discovery, invocation, host primitives, and conformance evidence. This is a specification issue: it resolves durable contract and capability decisions, not the implementation details of every future harness.

## Problem
Arcanum currently has Claude-specific skill and agent surfaces, while the multi-harness roadmap requires a canonical source plus adapters for Claude Code and Pi without silently degrading or drifting between copies. Existing prose identifies the goal and parity requirements but does not define a stable adapter schema, capability names, skill declarations, runtime reporting, or fallback rules.

## Expected Behavior
- The spec hub contains a concrete, versioned, harness-extensible adapter contract and stable capability vocabulary.
- Canonical skills declare required capabilities and ordered alternatives without naming Claude Code or Pi.
- Each adapter publishes native, emulated, or unsupported capability status with its mechanism and conformance proof.
- Unsupported required capabilities or missing emulated implementations block only the capability-dependent step and return an explicit diagnostic.
- A fallback may choose only among declared alternatives and may never silently degrade.
- Adapter manifests are checked into the repository, and Pi support is pinned and tested at Pi 1.11.0.
- The hub remains `Drafting` during this enhancement and reaches `Ready` only after the remaining implementation open points are resolved.
- The Fold map remains complete and every resolved open point is mapped to durable documentation or marked as implementation-only.

## Solution
## Scope and ownership
Use thin per-harness adapters around one canonical skill source. Add a dedicated top-level `adapters/` folder with `adapters/claude-code/` and `adapters/pi/` for implemented adapters. `harness` owns harness-specific adapter folders and manifests. `architect` owns the cross-harness contract, schema, and initial migration; existing specialists retain canonical skill content in their current scopes.

## Adapter contract
Add a checked-in, versioned manifest at `adapters/<harness>/adapter.json`. It is source data, not generated install state, and declares schema version, harness and adapter versions, supported harness version range/conformance pin, discovery paths, and capability entries. A shared schema validates the manifest. Unknown fields remain subject to schema-version compatibility rather than silently changing behavior.

```json
{
  "schemaVersion": 1,
  "harness": "pi",
  "adapterVersion": "<implementation version>",
  "harnessVersion": { "min": "1.11.0", "exactForConformance": "1.11.0" },
  "discovery": {
    "skillRoot": "<adapter-relative install target>",
    "canonicalSource": "<canonical skill source relative to adapter root>"
  },
  "capabilities": {
    "skill.discovery": { "status": "native", "mechanism": "<description>", "proof": "<test or smoke-test id>" }
  }
}
```

## Capability vocabulary
Define stable capability names for: skill discovery, invocation, and metadata; subagent dispatch and parallelism; context handoff and clear; structured choice and TTY prompting; permission prompts and allowlists; unattended loops and re-entry; configuration resolution; shell execution; file, git, and GitHub operations. Names are versioned contract values, not harness API names. Additions require a new contract need; renaming or removal is breaking.

## Skill capability declarations
Canonical `SKILL.md` frontmatter declares requirements, without adapter branches or harness names. Requirements are a flat list of capability names; alternatives are a separate ordered mapping. This keeps the capability set auditable while making fallback precedence explicit:

```yaml
---
name: example
description: Example skill
requires:
  - skill.discovery
  - skill.invocation
  - shell.execute
  - file.read_write
alternatives:
  user.choice:
    - user.structured_choice
    - tty.prompt
---
```

The launcher resolves the declared requirements and alternatives before each capability-dependent step. It does not infer fallback behavior, inspect harness internals, or proceed silently when no declared alternative is available.

## Adapter reporting and fallback
A capability entry is `native`, `emulated`, or `unsupported`, with a mechanism and proof identifier. `native` uses the host primitive; `emulated` preserves the observable contract in a deterministic, tested way; `unsupported` is an explicit blocker for that capability. Missing manifests, malformed/unknown schemas, missing requirements, and unsupported required capabilities produce an explicit diagnostic and block only the capability-dependent step. The rest of the skill may continue if it has no dependency on that capability. Fallback never accepts free-text yes/no or assumes a default.

## Verification
Use a capability-by-capability conformance matrix covering Claude regressions and Pi discovery/invocation, subagents, handoff/clear, unattended re-entry, choice/TTY, permissions, configuration, install/update, fresh and repeat installs, interactive and headless use, absent capabilities, and pre-existing file conflicts. Pi parity requires no required unsupported or unproven emulated capability.

## Alternatives rejected
Reject per-harness skill copies and runtime markdown rewrites because they drift. Reject one oversized `supportsEverything` boolean and ad hoc shell-variable protocols because they do not provide schema, version, or proof semantics. Reject embedding alternatives inside a flat requires list or silently degrading optional fallbacks because neither makes fallback intent unambiguous.

## Benefits
- Gives implementation work a concrete contract instead of another open-ended architecture discussion.
- Prevents harness-specific copies and silent behavior degradation.
- Makes capability gaps and fallback behavior diagnosable and testable.
- Establishes a stable base for future harnesses while limiting the first implementation to Claude Code preservation and Pi parity.
