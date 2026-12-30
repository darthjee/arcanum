# Shared global config: target, unset and protect global writes

**Spec hub:** [docs/agents/specs/harness-neutral-global-config/specs.md](docs/agents/specs/harness-neutral-global-config/specs.md)

## Context

Once the shared file is read, global writes and unsets must target the right file and never damage either one (#1109).

This issue implements part of the spec for #1113. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [Writes](docs/agents/specs/harness-neutral-global-config/writes.md)

## What needs to be done

- Apply the target rules for set, unset and read-modify-write in the shell and shared writers and the `core/` config classes, including the explicit harness and shared targets.
- Add the lock order, atomic write and malformed-file refusals for both global files.
- Return and report the changed file on every global write.
- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Acceptance criteria

- [ ] A default write updates the harness file when it defines the key, and the shared file otherwise.
- [ ] A malformed global file is never overwritten.
- [ ] Every global write names the file it changed.
- [ ] Specs cover targeting, unset, locking and malformed files, with a temporary `HOME`.

## Dependencies

Blocked by the issue that reads the shared file as a fallback.
