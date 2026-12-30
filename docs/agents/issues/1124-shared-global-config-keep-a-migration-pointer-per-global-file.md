# Shared global config: keep a migration pointer per global file

**Spec hub:** [docs/agents/specs/harness-neutral-global-config/specs.md](docs/agents/specs/harness-neutral-global-config/specs.md)

## Context

Each global file needs its own migrations pointer, and global migrations must work without a harness folder (#1109).

This issue implements part of the spec for #1113. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [Migration pointers](docs/agents/specs/harness-neutral-global-config/runtime.md#migration-pointers)

## What needs to be done

- Keep one `.migrations.version` per global file, support `"origin": "shared"` in manifests, and fall back to the shared pointer without a harness folder.
- Halt a run, advancing no pointer, when a global write is skipped or refused.
- Ship the no-op seed `global` entry.
- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Dependencies

Blocked by the global write targeting issue of this split. The seed entry must ship in the same release as the first read of the shared file.

## Acceptance criteria

- [ ] `harness` and `shared` entries each use their own pointer.
- [ ] A skipped or refused write halts the run, even for a `skippable` entry.
- [ ] The seed entry is shipped.
- [ ] Specs use a temporary `HOME` and temporary harness directories.
