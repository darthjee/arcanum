# Shared Push Guard

Hub: [specs.md](specs.md)

## Field preservation is a security property

The verdict depends on the pointer being present, so the greatest risk to this feature is the issue losing its pointer, not the spec going missing.

**Rationale:** a rewrite that rebuilds the body drops the pointer. The resolver then sees `none`, automation proceeds, and the implementation runs without the contract that justified it, with zero errors.

## Covered skills

Five body-push paths rewrite an existing issue body, and the guard binds all of them:

- `discuss-issue`: redrafts the sections.
- `enhance-issue`: publish.
- `auto-new-issue`: syncs the body from the local file.
- `auto-rewrite-issue`: the autonomous rewrite.
- `arcanum-split-issue`: the parent republish (`steps/discuss.md` step 3), which rewrites the parent issue's body.

Not covered:

- `monitor-issues` never pushes a body. It only queues ids for `auto-rewrite-issue`.
- `arcanum-split-issue`'s sub-issue creation and `arcanum-create-issue` create bodies rather than rewrite them. The exception is the spec-driven split's updates to the implementation-split issue's body, which go through the guard (see [reentrancy.md](reentrancy.md)).

## Mechanism

- One native-only command, shared by cross-skill reference, runs at every body-push path before `gh issue edit`. It is enforced by code, not by an instruction in a prompt.
- It fetches the current body from GitHub, extracts the pointer with the **resolver's parser** (one parser, no drift; see [pointer.md](pointer.md) and [resolver.md](resolver.md)), and compares it with the new body.
- Cosmetic differences (trailing whitespace, CRLF line endings) are normalised before the compare. Any other difference (the key, the link text, the target, extra text) is a change.
- A failure to fetch the current body **fails closed**: the push is refused with a non-zero exit.
- **Rationale:** this deliberately differs from the dependency fetch at queue entry, which fails open (see [ordering.md](ordering.md#fetch-failure)). A silent pointer drop is the exact risk the guard exists to prevent.

## Outcomes

| Current body | New body | Outcome |
| --- | --- | --- |
| No pointer | No pointer | Pass the new body through unchanged. |
| No pointer | Adds a pointer | Pass, with a warning. |
| Pointer | Keeps it verbatim, on any line | Pass, without relocating it. |
| Pointer | Drops it | Re-insert the original line, warn, and push. |
| Pointer | Changes it | Refuse the push with a non-zero exit, unless the caller passes `--allow-pointer-change`. |

- **Addition.** Adding a pointer is a new claim, never a loss. The split's "add the pointer" path relies on this (see [reentrancy.md](reentrancy.md#readiness-gate)).
- **Moved pointer.** A pointer kept verbatim off the canonical spot is honoured by the resolver, which warns about it.
- **Dropped pointer.** The original line is re-inserted verbatim at the canonical spot defined in [pointer.md](pointer.md#placement), whether the new body opens with an H1, has no H1, or is empty. An empty new body becomes the pointer line alone.
- **Moved into a fenced code block.** The parser skips fenced pointers, so this counts as dropped: the original line is re-inserted at the canonical spot, and the fenced copy stays.
- **Invalid current pointer** (for example, text and target differ). It is protected verbatim. The guard protects the claim, not its validity; fixing it is the dialogue's job.
- **Two pointer lines in the current body.** Only the first match is protected; later ones may be dropped. A new body that keeps the first and adds another passes (the resolver warns).
- **Issue state.** The guard is indifferent to it: a closed issue behaves the same.
- **Race.** An edit made on GitHub between the guard's fetch and the push is an accepted race, out of scope.

## Pointer changes

- Only two dialogue options pass `--allow-pointer-change`: "fix the field", and "update the pointer" (Repoint, for a rename). See [dialogue.md](dialogue.md#options).
- The override permits a change, never a removal. A new body that drops the pointer under the override still gets it re-inserted.
- Removing a pointer is not supported by the pipeline. It takes a manual edit on GitHub.

## Required regression tests

These tests are part of the contract:

- A rewrite that drops the pointer gets it back.
- A changed pointer without the override fails.
- A body with no pointer is untouched.

The full edge-case table, with the planned test for each case, is in [testing.md](testing.md#push-guard).
