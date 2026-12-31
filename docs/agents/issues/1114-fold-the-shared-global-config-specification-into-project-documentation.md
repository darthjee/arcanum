# Fold the shared global config specification into project documentation

**Spec hub:** [docs/agents/specs/harness-neutral-global-config/specs.md](docs/agents/specs/harness-neutral-global-config/specs.md)

## Context

arcanum is being made to run on other agent harnesses, but its global configuration lives only inside the harness folder. #1109 adds a shared `~/.arcanum/config.json`, read as a fallback after the harness file. The parent issue holds the decisions already agreed.

This is the fold issue for the spec of #1109. It moves the spec's durable content into `docs/agents` and removes the spec. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## What needs to be done

Follow the fold step order in `docs/agents/architecture/spec-pipeline.md#fold`:

1. Run the `spec_fold_check` preflight (#946) before editing anything. Do not proceed while it refuses.
2. Write each destination named in the hub's `## Fold map`, with its provenance footer ``> Folded from spec `<hub path>` by #<this issue>.``. Fold the final state, in present tense, never pasted verbatim. Create a map destination that does not exist yet.
3. Remove the spec files (or the topic directory) and the hub's row from `docs/agents/specs.md`, last.

Never rewrite historical issues. A re-run with the same map changes nothing and never duplicates folded content or a footer.

## Acceptance criteria

- [ ] `spec_fold_check` passes before the edits, and `spec_fold_check --verify` passes on the PR.
- [ ] Every destination in the `## Fold map` carries its provenance footer.
- [ ] No spec file and no `docs/agents/specs.md` row for the hub remain.

## Dependencies

The implementation issues created by the implementation split of #1109.
