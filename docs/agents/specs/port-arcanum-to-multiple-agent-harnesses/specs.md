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

## Target Layout

- Shared, harness-neutral skill content lives under `skills/<skill-name>/`. A skill directory contains `SKILL.md`, auxiliary markdown, and harness-neutral deterministic logic. This is one canonical source tree for every harness.
- Harness-specific files live under `adapters/<harness>/` (initially `adapters/claude-code/` and `adapters/pi/`). Each adapter directory may contain its checked-in manifest, harness-specific adapter code, and adapter tests. Additional harnesses may add sibling directories without changing canonical skill content.
- Existing unrelated root areas (`core/`, `shared/`, `cli/`, `docs/`, `arcanum/`, and others) remain where they are. Skill relocation does not flatten or merge unrelated project areas.
- Canonical skill bodies are never copied or transformed at runtime. Harness adapters translate discovery, invocation, and host primitives at a narrow boundary.

## Migration and Conflict Handling

- Fresh installs use the target layout directly.
- Existing Claude Code installs, git-clone installs, and existing Pi.dev skill installs are recognized and migrated by the installer/updater. Repeated installs and updates are idempotent and safely re-runnable.
- Migration removes or replaces only paths positively established as Arcanum-owned through install metadata or a manifest. It never infers ownership from a familiar filename. User-owned files, host-specific files, and unrelated files are preserved.
- A destination conflict is reported and left untouched. If the conflict is at a destination Arcanum requires, the affected migration stops with an actionable recovery path instead of silently overwriting, partially succeeding, or deleting the user's file.
- Interactive decisions use deterministic scripts and explicit repo/target paths. TTY prompts use the project's structured/Tty-first convention; headless behavior must use the declared structured fallback, never free-text yes/no.
- Layout migration is installation-level by default, not a repository migration. A per-repository migration is required only when implementation proves a repo-local config shape or semantics must change, and must ship with the release that introduces it.

## Key Decisions

- **Architecture alternative:** Keep one canonical skill source with thin per-harness adapters. Reject per-harness skill copies because they drift. Design the adapter contract to admit future harnesses, but implement only Claude Code preservation and Pi.dev support in this migration; defer other adapters.
- **Capability gaps and edge cases:** Map every current Claude Code capability to its Pi.dev equivalent. The adapter must preserve the behavior or emulate the missing host primitive; do not silently degrade and still claim parity. Treat unsupported behavior as a blocker to declaring Pi.dev support complete. Cover interactive and headless use, absent host capabilities, repeat installs/updates, and conflicts with pre-existing user files.
- **Verification:** Define a capability-by-capability conformance matrix. Test Claude Code regressions, Pi.dev discovery/invocation and orchestration, and installer/update behavior for fresh and existing installs. Require repeatable/idempotent migration checks and a Pi.dev smoke test against the supported Pi version.
- **Security and performance:** Preserve least privilege and each harness's permission controls; an adapter may narrow permissions but must not broaden them to emulate parity. Restrict handoff to Arcanum skills. Avoid per-harness copies or runtime transformations of shared skill bodies.
- **Migration:** Handle layout and installation migration in the installer/updater, including existing Claude installs, git-clone installs, and existing Pi skill installs. Make migration idempotent and non-destructive: preserve or report user-owned conflicts rather than overwriting them. This is an installation migration, not a per-repository config migration unless the design proves a repo-local config shape must change.
- **Script-driven interaction:** Keep install/update decisions in deterministic scripts with explicit harness selection and safe non-interactive behavior; do not put multi-step selection logic in skill prose. Preserve the project's TTY-first interaction convention where prompts are needed.

## Adapter Contract and Capability Model

### Checked-in adapter manifest

Each implemented harness has a checked-in manifest at `adapters/<harness>/adapter.json`. It is source data, not generated install state. The initial layout is `adapters/claude-code/` and `adapters/pi/`; additional harnesses may add sibling directories without changing canonical skill content.

The version-1 contract has this shape:

```json
{
  "schemaVersion": 1,
  "harness": "pi",
  "adapterVersion": "<adapter release version>",
  "harnessVersion": {
    "min": "1.11.0",
    "exactForConformance": "1.11.0"
  },
  "discovery": {
    "skillRoot": "<adapter-relative install target>",
    "canonicalSource": "<canonical skill source relative to adapter root>"
  },
  "capabilities": {
    "skill.discovery": {
      "status": "native",
      "mechanism": "<how this harness provides discovery>",
      "proof": "<conformance test or smoke-test id>"
    }
  }
}
```

A shared schema validates manifests before use. Each capability status entry includes `status`, `mechanism`, and `proof`. `mechanism` is a non-empty description for `native` and `emulated`; for `unsupported`, it states the reason and remediation. Unknown schema versions fail explicitly. Unknown fields may be ignored only when the declared schema version permits them. Missing or malformed manifests fail before skill discovery.

Adapters are a narrow translation boundary for discovery, invocation, and host primitives. They do not copy or transform canonical skill bodies at runtime, and canonical skill instructions do not branch on harness names or inspect adapter internals.

### Stable capability vocabulary and skill declarations

Capability identifiers are stable, versioned contract values rather than harness API names. The initial vocabulary is:

- `skill.discovery`, `skill.invocation`, `skill.metadata` — discover/load skills, invoke by name with arguments, and expose name/description metadata.
- `subagent.dispatch`, `subagent.parallel` — scoped specialist dispatch and concurrent independent dispatch.
- `context.handoff`, `context.clear` — hand off a command and clear conversation state before continuation.
- `user.structured_choice`, `tty.prompt` — constrained user choices and deterministic `/dev/tty` prompts.
- `permission.prompt`, `permission.allowlist` — host-controlled approval and narrowly scoped permission grants.
- `unattended.loop`, `unattended.reentry` — repeated unattended execution and resumption/re-entry.
- `config.resolve` — resolve supported configuration tiers consistently.
- `shell.execute`, `file.read_write`, `git.operations`, `github.operations` — deterministic scripts, repository files, scoped git operations, and issue/PR operations through supported boundaries.

Canonical `SKILL.md` frontmatter declares a flat list of required capabilities and a separate ordered alternatives map:

```yaml
requires:
  - skill.discovery
  - skill.invocation
  - shell.execute
alternatives:
  user.choice:
    - user.structured_choice
    - tty.prompt
```

Every requirement must be available as `native` or `emulated` at the point of use. Alternatives are tried in declared order; adapters do not infer alternatives. Renaming or removing a capability is a breaking contract change. New vocabulary is added only when canonical skills need it.

### Reporting, fallback, and step-level failures

Capability reports use exactly three statuses:

- `native`: the host provides the primitive directly.
- `emulated`: the adapter or a deterministic script preserves the observable contract and has conformance-test proof.
- `unsupported`: the primitive is unavailable; the entry gives a reason and remediation.

Before each capability-dependent step, the launcher checks that step's required capability and resolves its declared alternatives. If a required capability is missing, `unsupported`, or has an unproven emulation, the adapter returns an explicit diagnostic and blocks that step only; unrelated steps may continue. A skill must not silently weaken behavior or assume a default. In headless mode, user-choice fallback is permitted only through a declared mechanism and must not become free-text yes/no.

A capability-by-capability conformance matrix records status, implementation mechanism, proof, harness/version, interactive/headless behavior, and blockers. A parity claim is prohibited while a capability required for the claimed behavior is unsupported or has unproven emulation. Permission emulation must preserve least privilege; adapters may narrow permissions but must not broaden them to claim parity. Handoff remains restricted to Arcanum skills.

### Supported Pi version

The current Pi.dev installation is `1.11.0`. The initial Pi adapter uses `1.11.0` as both its minimum supported version and exact conformance/smoke-test pin. Broadening or changing the supported range requires updating the manifest and running repeatable conformance and smoke tests.

## Ownership

- **`harness` specialist:** created before foundation implementation starts and explicitly owns `adapters/<harness>/` manifests, harness-specific adapters, and adapter tests after the migration handoff.
- **`architect`:** owns the cross-harness schema, capability contract, layout migration coordination, and shared responsibility for the foundation and initial Pi.dev parity migration through handoff.
- **Existing specialists:** retain ownership of shared skill content and existing project areas by type; they do not own harness adapter manifests or harness-specific adapters.
- **Documentation:** the agent roster and project instructions must name the `harness` specialist and its handoff boundary in the same implementation work that creates it.

The implementation split creates the dedicated harness-agent issue first. The foundation Epic is blocked by creation and recording of that agent; it must not be created as actionable implementation until the agent issue is defined. Existing content specialists complete shared-skill content work independently, while the architect coordinates cross-agent layout and migration changes.

## Open Points

Detailed implementation planning and any split into part files remain open for #1093 / #1094:

- The full per-capability conformance checklist and regression-matrix details, including the implementation-specific proof cases for each adapter.

## Fold map

| Part / section | Destination |
| --- | --- |
| hub: Goal, Scope and Epic Boundaries | `drop` (tracking/planning context superseded by implementation) |
| hub: Target Layout | `docs/agents/architecture/overview-and-layout.md` (record the canonical `skills/` source and `adapters/<harness>/` layout) |
| hub: Migration and Conflict Handling | `docs/agents/architecture/install-and-release.md` (record idempotent, non-destructive installation migration and conflict behavior) |
| hub: Key Decisions and Adapter Contract and Capability Model | `docs/agents/architecture/overview-and-layout.md` and `docs/agents/architecture/install-and-release.md` (record the durable canonical-source/adapter contract, capability semantics, and installer decisions) |
| hub: Ownership | `docs/agents/architecture/agent-roster-and-delegation.md` (record `harness` specialist ownership, agent-first sequencing, and architect handoff) |
| hub: Open Points | `drop` (remaining adapter-specific conformance matrix detail is tracked for #1093 / #1094) |
