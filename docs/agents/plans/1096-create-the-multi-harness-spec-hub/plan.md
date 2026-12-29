# Plan: Create the multi-harness spec hub

Issue: [1096-create-the-multi-harness-spec-hub.md](../../issues/1096-create-the-multi-harness-spec-hub.md)

## Overview

Create a hub-only pipeline spec file at `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` (no `## Parts` section) pre-populated with all decisions and context already defined in #1092, #1093, and #1095, and register it in `docs/agents/specs.md` under `## Active specs` with Status `Ready`.

## Context

- Issue #1096 creates the hub-only spec file while #1093 (*Generate the multi-harness and Pi.dev parity specification*, `Spec Generation`, `Epic`, spawned from #1092) remains the authoritative generation issue that can expand it with part files later if needed.
- Origin Epic: #1092 (*Port arcanum to multiple agent harnesses*).
- Fold issue: #1095 (*Fold the multi-harness specification into project documentation*).
- Pipeline spec hub rules live in `docs/agents/specs.md` (`## Pipeline specs`):
  - Required bullet fields directly under the H1 title: `- **Status:** Ready`, `- **Origin:** #1092`, `- **Folded by:** #1095` (bare `#N` syntax, no URLs or cross-repo prefixes).
  - Required `## Fold map` two-column table covering every `##` section of the hub except `## Parts` and `## Fold map`, using `hub:` row labels when there is no `## Parts` section.
  - Destination cells are either `drop` (optional parenthesised reason) or backticked `docs/agents/...` paths (no `..`) joined by ` and `.
- Documentation-only change under existing `docs/agents/specs/`; no repo migration, no script-driven interaction, no new root-level folder, and no specialist implementation work.

## Implementation Steps

### Step 1 — Create the hub-only pipeline spec file

Create `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` with no `## Parts` section and the following structure:

1. H1 title (`# Port Arcanum to Multiple Agent Harnesses`) followed immediately by the pipeline fields:
   - `- **Status:** Ready`
   - `- **Origin:** #1092`
   - `- **Folded by:** #1095`
2. Concise, well-structured `##` sections capturing every decision and requirement already recorded in #1093:
   - `## Goal` — one canonical skill source with thin per-harness adapters, preserving Claude Code behavior and bringing Pi.dev to feature parity; other harnesses deferred.
   - `## Scope and Epic Boundaries` — sequential two-Epic structure: multi-harness foundation Epic first (enabling multiple harnesses while preserving Claude Code), Pi.dev feature-parity Epic second (discovery and invocation, subagents, context handoff/clearing, unattended loops, permissions, configuration resolution, installation/update, validation/documentation). Record explicitly that the Pi.dev Epic is blocked by the foundation Epic.
   - `## Key Decisions` — cover each decision bullet from #1093:
     - Architecture alternative (canonical skill source + thin adapters; reject per-harness skill copies).
     - Capability gaps and edge cases (capability mapping, preserve or emulate host primitives, no silent degradation, interactive/headless, repeat installs/updates, pre-existing user-file conflicts).
     - Verification (capability-by-capability conformance matrix, Claude Code regression tests, Pi.dev discovery/invocation and orchestration checks, idempotent migration/install tests, Pi.dev smoke test against supported Pi version).
     - Security and performance (least privilege, narrow-only permission handling, handoff restricted to Arcanum skills, no per-harness copies or runtime transforms of shared skill bodies).
     - Migration (idempotent, non-destructive installer/updater migration for existing Claude, git-clone, and Pi skill installs; not a per-repo config migration unless proven necessary).
     - Script-driven interaction (deterministic scripts with explicit harness selection, safe non-interactive behavior, TTY-first prompts).
   - `## Ownership` — new `harness` specialist agent created via a dedicated issue during the later implementation split (not during spec generation); `architect` shares responsibility through completion of the foundation and initial Pi.dev parity migration, then hands off harness-specific adapters; existing specialists retain ownership of shared skill content by type; roster and instructions updated for the new layout.
   - `## Open Points` — note that detailed technical design and any split into part files remain open for #1093 / #1094 (e.g. exact adapter contract schema, top-level folder layout, supported Pi version pin, and per-capability conformance checklist details).
   - `## Fold map` — two-column table using `hub:` rows covering every `##` section above (and excluding `## Fold map` itself):
     - `hub: Goal, Scope and Epic Boundaries` → `drop` (tracking/planning context superseded by implementation)
     - `hub: Key Decisions` → `docs/agents/architecture/overview-and-layout.md` and `docs/agents/architecture/install-and-release.md` (update with durable multi-harness architecture and installer decisions)
     - `hub: Ownership` → `docs/agents/architecture/agent-roster-and-delegation.md` (record `harness` specialist ownership and handoff)
     - `hub: Open Points` → `drop` (resolved before or during implementation)

Verify that every `##` heading except `## Fold map` appears in some `hub:` row, that no `## Parts` heading is present, and that every destination path starts with `docs/agents/` without `..` (or is `drop`).

### Step 2 — Register the hub in `docs/agents/specs.md` and verify resolution

Edit `docs/agents/specs.md` under `## Active specs` to add the row:

```markdown
| [Port Arcanum to Multiple Agent Harnesses](specs/port-arcanum-to-multiple-agent-harnesses/specs.md) | One canonical skill source with thin per-harness adapters: multi-harness foundation preserving Claude Code, followed by Pi.dev feature parity. | Ready |
```

Then validate:
- Hub path, `Status: Ready`, `Origin: #1092`, `Folded by: #1095`, and `## Fold map` coverage match `docs/agents/specs.md` rules verbatim.
- `docs/agents/specs.md` links cleanly to `specs/port-arcanum-to-multiple-agent-harnesses/specs.md` and displays Status `Ready`.
- Existing spec parser/resolver checks accept the new hub without `partial` or `invalid` errors (e.g. `node core/bin/arcanum spec-resolve "$REPO_PATH" 1093` or checking the hub via the repo's spec resolver helper, without modifying #1093).

## Files to Change

- `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` — new hub-only pipeline spec file with `Status: Ready`, `Origin: #1092`, `Folded by: #1095`, decisions/boundaries/ownership from #1093, and `## Fold map`.
- `docs/agents/specs.md` — add the matching `Ready` row under `## Active specs`.

## Notes

- Once `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` is committed, `spec-preflight`'s row 1b exemption for #1093 no longer applies, so the hub must be structurally valid from its first commit to avoid blocking #1093, #1094, or #1095.
- This plan does not touch `docs/agents/specs/shell-engine-removal.md`, any existing skills/scripts, `.claude/agents/`, or GitHub issues #1092, #1094, or #1095.
- No CI job in `.circleci/config.yml` specifically validates `docs/agents/specs/`; verification in Step 2 relies on matching the `docs/agents/specs.md` contract and checking against the repo's spec resolver.
