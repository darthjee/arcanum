# Write the guard and ordering rules

Write the behaviour-changing decisions from the issue's "Edge cases: push guard" and "Edge cases: queue entry and pop" tables into their owning parts.

**`guard.md`:**

- `## Mechanism`: before the compare, normalise cosmetic differences (trailing whitespace, CRLF line endings). Any other difference (the key, the link text, the target, extra text) is a change. Fetching the current body **fails closed**: the push is refused with a non-zero exit. Add a `**Rationale:**` line explaining why this deliberately differs from `ordering.md`'s fail-open dependency fetch.
- `## Outcomes`, rewritten to cover:
  - No pointer in the current body, and the new body adds one: pass, with a warning. An addition is a new claim, never a loss. The split's "add the pointer" path relies on this.
  - No pointer in either body: pass unchanged (existing rule).
  - Kept verbatim, on any line: pass, without relocating it. The resolver warns when it is off the canonical spot.
  - Dropped: re-insert at the canonical spot whether the new body opens with an H1, has no H1, or is empty. An empty body becomes the pointer line alone. Moving the pointer into a fenced code block counts as a drop: the original line is re-inserted and the fenced copy stays.
  - Changed: refused without `--allow-pointer-change`. The override permits a change, never a removal. A body that drops the pointer under the override still gets it re-inserted. Removing a pointer is not supported by the pipeline and takes a manual edit on GitHub.
  - A current pointer that is itself `invalid` is protected verbatim. The guard protects the claim, not its validity.
  - Two pointer lines in the current body: only the first match is protected.
  - The guard is indifferent to issue state (closed issues behave the same).
  - The race between the fetch and the push is accepted and out of scope.
- Callers of `--allow-pointer-change`: name both dialogue options, "fix the field" and "update the pointer" (Repoint, for a rename). Replace "Only the dialogue's 'fix the field' option passes it".
- `## Required regression tests`: keep the three tests. Add a pointer to `testing.md` for the full edge-case table.

**`ordering.md`:**

- `## Queue entry`:
  - Only a `completed` closure satisfies a blocker. A blocker closed as not planned or as a duplicate still blocks: `#<id> is blocked by #<b>, closed as not planned`. Add a `**Rationale:**` line: stricter than GitHub's UI on purpose, because an abandoned spec issue must not let implementation through.
  - The in-progress issue stays at the head of the queue file until done, so an in-progress blocker counts as "queued ahead".
  - Refusals are per id, like Epics. The remaining ids are pushed in one call. Push order is never reordered: a dependent listed before its blocker is refused, and the blocker is pushed.
  - A cross-repo blocker (`owner/repo#n`) that is open is refused with `#<id> is blocked by owner/repo#n, which is outside this queue`.
  - Cycles are refused naturally with no dedicated detection. The message names the blocker.
- `## Pop time`: apply the same `completed`-only rule. Add the explicit no-cascade rule: when a blocker fails, its queued dependents are not removed and each one fails at its own pop. A blocker added after queue entry is caught here.
- `## Fetch failure`, split in two: at queue entry, accept with the warning `could not fetch blockers of #<id>; pop time will check`. At pop, **fail closed**: the item fails with `could not verify blockers of #<id>` and leaves the queue, with no requeue and no retry. Replace the current single "never blocks" sentence, which now only holds at entry.

## Files to Change

- `docs/agents/specs/spec-first-split-flow/guard.md`: addition-with-warning, cosmetic normalisation, fail-closed fetch, no removal under the override, fenced-move as drop, invalid and duplicate pointers, two override callers.
- `docs/agents/specs/spec-first-split-flow/ordering.md`: `completed`-only satisfaction, in-progress head, per-id refusal, cross-repo refusal message, no cascade, fail-open at entry and fail-closed at pop.
