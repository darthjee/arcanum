# Split the shared global config implementation work

**Spec hub:** [docs/agents/specs/harness-neutral-global-config/specs.md](docs/agents/specs/harness-neutral-global-config/specs.md)

## Context

arcanum is being made to run on other agent harnesses, but its global configuration lives only inside the harness folder. #1109 adds a shared `~/.arcanum/config.json`, read as a fallback after the harness file. The parent issue holds the decisions already agreed.

This is the implementation split for #1109. The spec was written by the earlier sub-issues of the split. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## What needs to be done

- Once the hub is `Ready`, run `/arcanum-split-issue` on this issue. That is the spec-driven split: it breaks the work into implementation issues that implement the spec's sections.
- Set the hub's `Status` to `Implementing`.

Dependencies: the two spec enhancement sub-issues of #1109.

## Acceptance criteria

- [ ] The hub's `Status` is `Implementing`.
- [ ] This issue has been split into implementation sub-issues that carry the same pointer.
