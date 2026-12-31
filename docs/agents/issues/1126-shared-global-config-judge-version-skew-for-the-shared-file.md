# Shared global config: judge version skew for the shared file

**Spec hub:** [docs/agents/specs/harness-neutral-global-config/specs.md](docs/agents/specs/harness-neutral-global-config/specs.md)

## Context

Version skew must be judged for each global file, and older CLIs and installs must be accounted for (#1109).

This issue implements part of the spec for #1113. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [Version skew](docs/agents/specs/harness-neutral-global-config/runtime.md#version-skew)

## What needs to be done

- Judge the shared file's skew on its own, embedding the `shared` migration versions apart from the `global` ones in the build.
- Report it in warnings, `info`, `doctor` and write refusals, and print the older-install note.
- Document the older-CLI behaviour in the end-user guide.
- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Acceptance criteria

- [ ] A write to a file that is `ahead` exits `5` unless `--force`.
- [ ] The older-install note appears on shared writes and in `doctor` as the spec says.
- [ ] Specs cover missing, no pointer, ahead, behind and the older-install note.

## Dependencies

Blocked by the migration pointer issue (#1124) and the CLI issue of this split (#1125).
