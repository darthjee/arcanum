# Generate the shared global config specification

**Spec hub:** [docs/agents/specs/harness-neutral-global-config/specs.md](docs/agents/specs/harness-neutral-global-config/specs.md)

## Context

arcanum is being made to run on other agent harnesses, but its global configuration lives only inside the harness folder. #1109 adds a shared `~/.arcanum/config.json`, read as a fallback after the harness file. The parent issue holds the decisions already agreed.

This issue generates the spec for #1109. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## What needs to be done

- Create the hub and its parts at the path in this issue's pointer, listing them under `## Parts`:
  - `resolution.md`: precedence, key-by-key fall-through, tiers, reporting of the value's source.
  - `writes.md`: global write and unset targeting, locking, malformed files.
  - `cli.md`: `arcanum config` behaviour and output.
  - `runtime.md`: migrations version pointer, Docker mount, version skew.
- Start the hub's `## Fold map`: map every part or section to a destination under `docs/agents`, or to `drop`. Later issues refine it.
- Set the hub `Status` to `Drafting`.
- Set the hub's `**Folded by:**` to the fold sub-issue of #1109 (the one carrying the `Spec Fold` label), written as a bare `#N`, the only form `docs/agents/specs.md` and the spec pipeline commands accept. This replaces the original wording, which asked for a descriptive phrase and no literal number.
- Add the row for the hub to `docs/agents/specs.md`.

## Acceptance criteria

- [ ] The hub exists at the pointer path and every part it lists exists.
- [ ] The hub has `Status: Drafting`, a `## Fold map` and a `**Folded by:**` line naming the fold sub-issue of #1109.
- [ ] `docs/agents/specs.md` has the row for the hub.

## Dependencies

None.
