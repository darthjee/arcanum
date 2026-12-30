# Refine global config write targeting and CLI behaviour

**Spec hub:** [docs/agents/specs/harness-neutral-global-config/specs.md](docs/agents/specs/harness-neutral-global-config/specs.md)

## Context

arcanum is being made to run on other agent harnesses, but its global configuration lives only inside the harness folder. #1109 adds a shared `~/.arcanum/config.json`, read as a fallback after the harness file. The parent issue holds the decisions already agreed.

This issue refines the spec for #1109. The spec hub is the path in this issue's `**Spec hub:**` pointer. Read the hub first; it is the source of truth.

Depends on the spec generation sub-issue of #1109.

## What needs to be done

Docs only. Refine these parts in place, in the hub's directory:

- `writes.md`: which file a global write or unset changes, what it reports, per-account overrides, and the edge cases (shadowed values, missing directory, unset `HOME`, malformed files).
- `cli.md`: `config` get, list, set, unset, setup, info, doctor, shortcuts and help, including how both global sources are shown.

Keep the hub's `## Fold map` in step with the changes: every part or section keeps a destination, or `drop`.

If this is the enhancement that closes last, set the hub's `Status` to `Ready`. Leave it `Drafting` otherwise.

## Acceptance criteria

- [ ] `writes.md` and `cli.md` are refined and consistent with the rest of the hub.
- [ ] The `## Fold map` still covers every part and section.
- [ ] The hub's `Status` is `Ready` only once the last enhancement has closed.
