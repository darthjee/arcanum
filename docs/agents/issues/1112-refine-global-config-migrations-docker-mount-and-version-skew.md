# Refine global config migrations, Docker mount and version skew

**Spec hub:** [docs/agents/specs/harness-neutral-global-config/specs.md](docs/agents/specs/harness-neutral-global-config/specs.md)

## Context

arcanum is being made to run on other agent harnesses, but its global configuration lives only inside the harness folder. #1109 adds a shared `~/.arcanum/config.json`, read as a fallback after the harness file. The parent issue holds the decisions already agreed.

This issue refines the spec for #1109. The spec hub is the path in the `**Spec hub:**` pointer above. It is the source of truth and must be read first. It depends on the spec generation sub-issue of #1109.

## What needs to be done

- Refine `runtime.md`, in place, in the hub's directory: where the global migrations version pointer lives for each file and how global migrations behave without a harness folder, the read-only Docker mount of both files, and how an older CLI or install is reported.
- Keep the hub's `## Fold map` in step with the changes: every part or section keeps a destination, or `drop`.
- This is the enhancement that closes last, so set the hub's `Status` to `Ready`, together with the spec's row in `docs/agents/specs.md`.

## Acceptance criteria

- [ ] The named parts are refined and consistent with the rest of the hub.
- [ ] The `## Fold map` still covers every part and section.
- [ ] The hub's `Status` is `Ready` only once the last enhancement has closed.
