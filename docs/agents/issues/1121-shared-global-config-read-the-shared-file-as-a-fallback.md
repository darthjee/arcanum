# Shared global config: read the shared file as a fallback

**Spec hub:** [docs/agents/specs/harness-neutral-global-config/specs.md](docs/agents/specs/harness-neutral-global-config/specs.md)

## Context

arcanum's global configuration only lives inside the harness folder. This issue adds `~/.arcanum/config.json` as a read fallback after the harness file (#1109).

This issue implements part of the spec for #1113. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [Key Decisions](docs/agents/specs/harness-neutral-global-config/specs.md#key-decisions), [Rejected alternatives](docs/agents/specs/harness-neutral-global-config/specs.md#rejected-alternatives), [Resolution](docs/agents/specs/harness-neutral-global-config/resolution.md), [Constraints](docs/agents/specs/harness-neutral-global-config/runtime.md#constraints)

## What needs to be done

- Resolve each key across local, repo, harness-global and shared-global tiers, in the shell readers (`arcanum/_lib/`), `shared/lib/config/`, the `core/` config classes and `cli/lib/tierFiles.js`.
- Report the two global sources separately (`origin`, `sources`), including in `/arcanum-check-config`.
- Keep harness directory resolution in one place.
- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Acceptance criteria

- [ ] A key the harness file does not define resolves from the shared file; a key it defines still wins.
- [ ] `null`, empty string, malformed or missing files and unset `HOME` behave as the spec says, and reads create nothing.
- [ ] `/arcanum-check-config` reports `sources.harness` and `sources.shared`.
- [ ] Shell and JavaScript parity specs run against a temporary `HOME`.

## Dependencies

None. It must ship in the same release as the migration pointer issue of this split (#1124), which holds the seed entry.
