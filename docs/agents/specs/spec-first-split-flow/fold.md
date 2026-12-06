# Fold

Hub: [specs.md](specs.md)

## The fold issue

The fold issue runs before any pointer can become orphaned. Its blocking edges are defined in [ordering.md](ordering.md).

It:

- Writes provenance into the destination docs in `docs/agents`.
- Removes the spec files or the topic directory.
- Removes the row from the `specs.md` index.
- Never rewrites historical issues.

**Rationale:** provenance at the destination, rather than a mutation of closed issues, keeps the pointer immutable. It also lets the resolver turn a bare not-found into an actionable message (see [resolver.md](resolver.md)).

It is a normal fold-type issue, carried out by an implementation agent in a single PR. Merging that PR is atomic, so a partial failure means an interrupted run on the issue branch.

### Step order

1. Run the [preflight](#preflight-spec_fold_check) before editing anything.
2. Write the destinations and their [provenance footers](#provenance-footer) first. A map destination that does not exist yet is created.
3. Remove the spec files and the `specs.md` index row last. For a single-file hub (`docs/agents/specs/<topic>.md`), only that file is removed. An index row that is already gone is a no-op.

On a re-run after an interrupted fold (some footers written, some spec files already deleted on the branch), the spec is read from the base branch (`git show origin/main:<path>`) when the working tree no longer has it.

## Preflight: `spec_fold_check`

`spec_fold_check` is a native-only command (like the resolver, with its own `core/spec` tree and a thin shim). The fold issue's plan runs it before editing anything. It prints either a pass or one line per failure.

**Rationale:** the checks are enforced by code, not by instructions in a prompt, matching the stance in [guard.md](guard.md#mechanism).

Usage: `spec_fold_check <hub path> <fold issue>` (through the shim, `spec_fold_check.sh <repo_path> <hub path> <fold issue>`). It is read-only: it writes no file and makes no mutating call.

The preflight reads the hub, its parts and the topic directory from the base ref (the configured safe branch), not from the working tree, so a re-run after an interrupted fold is still checkable. Every check runs, so one run reports every failure.

Output contract:

- `STATUS=pass` on stdout, exit 0.
- `STATUS=fail` followed by one `FAIL=<check>: <detail>` line per failure, in the table's order, exit 1.
- An operational error (bad usage, a failed issue listing, a hub or base ref git cannot read) exits non-zero with its message on stderr and no `STATUS=` line.

It refuses when:

| Check | Refuses when | Reports |
| --- | --- | --- |
| Open pointers | An open issue still carries the same pointer. It searches the repository's open issues for the exact pointer line, excluding the fold issue itself and `Epic`-labelled issues. | Those issues. |
| Complete map | A part under `## Parts`, or a hub section, has no `## Fold map` row. The map is fixed in a reviewed change; the fold never guesses a destination. | The unmapped entries. |
| Listed files | The topic directory holds files that are not listed under `## Parts`, or a listed part is absent at the base ref. Removing the directory would silently lose their content. A symlink is reported as unlisted, even when its name is listed. | Those files. |
| Destinations | A map destination is outside `docs/agents/`, is an absolute path, contains `..`, or is inside `docs/agents/specs/`, the tree the fold removes. | The failure. |
| Status | The hub's `Status` is not `Ready` or `Implementing`: `Drafting`, missing, or any unrecognized value. `Ready` and `Implementing` both pass, so a Flow A spec can be folded. | The failure. |
| Fold issue | `**Folded by:**` is missing or names a different issue. Only the named fold issue may fold. | The failure. |

### Post-fold verification

`spec_fold_check --verify <hub path> <fold issue>` runs against the fold PR and checks that:

- no spec files remain;
- no `specs.md` index row remains;
- at least one provenance footer carries that exact (hub path, `#N`) pair.

It runs on the fold PR's working tree, makes no network call, and has the same output contract as the preflight, with the checks `spec-files`, `index-row` and `footer`.

## The hub declares the map

- Every pipeline hub carries a `## Fold map`. Each section or part maps to a destination under `docs/agents` (an existing document, or a new one named in the map), or to `drop`.
- The generation issue starts the map, the enhancement issues refine it, and the fold only carries it out.
- The map can be reviewed before the fold runs, so the fold is idempotent and re-runnable. A re-run with the same map changes nothing and never duplicates folded content or a footer (see [Provenance footer](#provenance-footer)).

## Fold the final state

Durable content describes how the system *is* once implemented.

Keep:

- API definitions.
- Command and config contracts.
- Usage definitions.
- Behaviour that other agents rely on.

Drop:

- Status lines.
- Open points and TODOs.
- Implementation order and sub-issue lists.
- Rollout steps.
- Rejected alternatives.
- The `## Fold map` itself.

Folded content is rewritten into the destination's present-tense voice. It is never pasted verbatim.

## Provenance footer

- A visible line at the end of each destination section that received content: ``> Folded from spec `<hub path>` by #<fold issue>.``
- `<hub path>` is the path the pointer carries: `docs/agents/specs/<topic>.md` or `docs/agents/specs/<topic>/specs.md` (see [pointer.md](pointer.md)).
- The resolver greps `docs/agents` for that exact path and reports every match (see [resolver.md](resolver.md#git-evidence-for-missing)).
- Idempotency is keyed on (hub path, fold issue). A footer for the same hub path with a different `#N`, left by an older fold of a reused topic path, does not count, so a new footer is added.
