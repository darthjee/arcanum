# Write the fold rules and close the reentrancy gap

Write the issue's "Edge cases: fold" decisions and the `spec_fold_check --verify` mode (from "Testing strategy: acceptance mapping", row 7) into `fold.md`, and update `reentrancy.md`'s known gap.

**`fold.md`:**

- A new section, `## Preflight: spec_fold_check`. It describes a native-only command (like the resolver, with its own `core/spec` tree and a thin shim), run by the fold issue's plan before any edit. It prints a pass, or one line per failure. It is enforced by code, not by prompt instructions, matching `guard.md`'s stance. Its refusal checks are:
  - An open issue still carries the same pointer line. It searches the repository's open issues for the exact line, excluding the fold issue itself and `Epic`-labelled issues, and lists them.
  - An incomplete map: a part under `## Parts`, or a hub section, with no `## Fold map` row. It lists the unmapped entries, and the map is fixed in a reviewed change.
  - Files in the topic directory that are not listed under `## Parts`. It lists them.
  - A map destination outside `docs/agents/`, or containing `..`.
  - The hub's `Status` is not `Ready`.
  - `**Folded by:**` is missing or names a different issue.
- A new `### Post-fold verification` (or a subsection of the preflight). `spec_fold_check --verify <hub path> <fold issue>` checks that no spec files remain, no `specs.md` index row remains, and at least one footer carries that exact (hub path, `#N`). It runs against the fold PR.
- `## The fold issue` gains the step order: first write the destinations and footers, then remove the spec files and the `specs.md` index row last. On a re-run after an interrupted fold, the spec is read from the base branch (`git show origin/main:<path>`) when the working tree no longer has it. An index row that is already gone is a no-op. A single-file hub removes only the file. A map destination that does not exist yet is created.
- `## The hub declares the map` / `## Provenance footer`: idempotency is keyed on (hub path, fold issue). A footer for the same hub path with a different `#N` (a reused topic path) does not count, so a new footer is added. Footers and folded content are never duplicated. The resolver's footer grep reports every match. Update `resolver.md`'s footer sentence if it implies a single match.

**`reentrancy.md`**, `## Dependency links`: rewrite the "Known gap" bullet to say the gap is closed. The fold's `spec_fold_check` preflight refuses while any open issue still carries the pointer, so a missing fold link cannot let the fold run ahead of an implementation issue. Keep the best-effort link-creation wording.

## Files to Change

- `docs/agents/specs/spec-first-split-flow/fold.md`: step order, base-branch read, idempotency key, `spec_fold_check` preflight checks, `--verify` mode, new-destination creation, single-file hub, index-row no-op.
- `docs/agents/specs/spec-first-split-flow/reentrancy.md`: the "Known gap" is closed by `spec_fold_check`.
- `docs/agents/specs/spec-first-split-flow/resolver.md`: (only if needed) the footer grep reports every match.
