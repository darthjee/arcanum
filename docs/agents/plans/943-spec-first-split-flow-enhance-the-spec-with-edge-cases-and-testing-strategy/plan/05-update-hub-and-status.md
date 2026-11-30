# Update the hub, and the status if applicable

Update `docs/agents/specs/spec-first-split-flow/specs.md` per the issue's "Spec deliverable / Hub":

- **Scope (In):** add "The fold preflight and post-fold verification (`spec_fold_check`)."
- **Key decisions:** add "Edge cases and testing strategy: [testing.md](testing.md)". Place it before the acceptance line, or wherever it reads best in the list.
- **Open points:** remove the "#943, edge cases and testing strategy (`testing.md`)." bullet. Keep the #944 bullet and the canonical label-names bullet.
- **Parts:** add `- [testing.md](testing.md)`, next to `acceptance.md`.
- **Fold map:** add the row `| `testing.md` | `drop` (build history; the rules it restates are folded through their owning parts) |`.
- If step 03 added `spec_fold_check` as a fold-time concept that needs a destination, check that the existing `fold.md` row still covers it. It does: `fold.md` already maps to `docs/agents/specs.md` and `docs/agents/architecture/spec-pipeline.md`.

**Spec status:** run `gh issue view 944 --json state`.

- If #944 is `CLOSED`, set the hub's `- **Status:**` to `Ready`, and set the Status column of the "Spec-first split flow" row in `docs/agents/specs.md` to `Ready`.
- Otherwise, leave both at `Drafting`. #944 was open when this plan was written.

## Files to Change

- `docs/agents/specs/spec-first-split-flow/specs.md`: Key decisions, Scope, Open points, Parts, Fold map, and (conditionally) Status.
- `docs/agents/specs.md`: (only if #944 is closed) the index row's Status column.
