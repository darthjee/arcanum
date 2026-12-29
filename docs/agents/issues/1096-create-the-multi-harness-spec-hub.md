# Issue: Create the multi-harness spec hub

## Description
Create a hub-only pipeline spec file at `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` (omitting `## Parts`) populated with all information already available from #1092, #1093, and #1095, and register it in `docs/agents/specs.md`.

- Related issue: #1093 (*Generate the multi-harness and Pi.dev parity specification*), labelled `Spec Generation` and `Epic`.
- Origin Epic: #1092 (*Port arcanum to multiple agent harnesses*).
- Fold issue: #1095 (*Fold the multi-harness specification into project documentation*).
- Target spec hub path: `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md`.

## Problem
The pipeline spec hub does not exist yet on disk. While #1093 already tracks generating the full specification (and receives the `spec-preflight` row 1b exemption while the hub has no git history), we need a dedicated issue to create the hub-only `specs.md` file with valid pipeline metadata, the decisions already captured in #1093, and its index entry.

## Expected Behavior
- `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` exists as a hub-only spec (no `## Parts` section) and declares the required pipeline fields directly under its H1 title using bare `#N` syntax:
  - `- **Status:** Ready` (matching #1093, which has no enhancement issues in its split)
  - `- **Origin:** #1092`
  - `- **Folded by:** #1095`
- The hub captures all decisions and context already defined in #1093:
  - Single canonical skill source with thin per-harness adapters (rejecting per-harness skill copies); Claude Code preservation and Pi.dev parity in scope, other harnesses deferred.
  - Sequential two-Epic structure and dependency: multi-harness foundation Epic first, Pi.dev feature-parity Epic second (blocked by the foundation Epic).
  - Capability gap/edge-case handling (preserve or emulate host primitives; no silent degradation; interactive and headless use, repeat installs/updates, user-file conflicts).
  - Verification expectations (capability-by-capability conformance matrix, Claude Code regression tests, Pi.dev discovery/invocation and orchestration checks, idempotent migration/install tests, Pi.dev smoke test).
  - Security and performance (least privilege, adapters may narrow but never broaden permissions, handoff restricted to Arcanum skills, no per-harness copies or runtime transformations of shared skill bodies).
  - Migration strategy (idempotent, non-destructive installer/updater migration for existing Claude, git-clone, and Pi skill installs; not a per-repo config migration unless proven necessary).
  - Script-driven interaction (deterministic scripts with explicit harness selection and TTY-first prompts).
  - Ownership (new `harness` specialist agent created in a dedicated issue during the later implementation split; architect shares responsibility through foundation and initial Pi.dev parity migration, then hands off harness-specific adapters; existing specialists retain shared skill content by type).
- The hub includes a `## Fold map` table using `hub:` rows that cover every `##` section of the hub except `## Fold map`, mapping each to a destination under `docs/agents/` or `drop`.
- `docs/agents/specs.md` includes a matching row under `## Active specs` with Status `Ready`.
- `spec-preflight` / spec resolution passes against the new hub without `partial` or `invalid` errors.

## Solution
- Create `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` as a hub-only spec following the pipeline spec hub format in `docs/agents/specs.md`, omitting `## Parts` so #1093 can expand it with detailed parts later if desired.
- Populate every section with the decisions, Epic boundaries, ownership model, and requirements already documented in #1093, referencing #1092 as Origin and #1095 as Folded by.
- Add the corresponding row to `docs/agents/specs.md` under `## Active specs` with Status `Ready`.
- **Out of scope:** creating separate part files, implementing the multi-harness foundation or Pi.dev parity work, creating the `harness` specialist agent, modifying skills/scripts, or editing #1092, #1094, or #1095.
- **Migration / interaction / ownership:** documentation-only change under the existing `docs/agents/specs/` folder; no repo migration, no script-driven interaction, and no new root-level folder.

## Benefits
- Puts a structurally valid, pre-populated pipeline spec hub on disk with `Status: Ready`, aligned with #1092, #1093, and #1095, without breaking `spec-preflight`.
- Note on edge cases: once the hub exists on disk, `spec-preflight`'s row 1b exemption for #1093 no longer applies, so the hub must be structurally valid in its first commit.
