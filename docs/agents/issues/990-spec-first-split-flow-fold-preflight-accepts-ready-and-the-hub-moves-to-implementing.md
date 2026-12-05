## Description
Prerequisite for the fold issue #946 (epic #938). `spec_fold_check` refuses to fold the spec-first split flow spec:

```text
STATUS=fail
FAIL=status: Status is Ready; only Implementing can be folded
```

Two problems cause this:

- **The code diverges from the contract.** `core/lib/utils/spec-hub/SpecFoldPreflight.js` (from #968) sets `FOLDABLE_STATUS = 'Implementing'`. The spec (`docs/agents/specs/spec-first-split-flow/fold.md`, the "Status" check) and `docs/agents/specs.md` ("A spec can be folded from `Ready` or `Implementing`, never from `Drafting`") both say that `Ready` and `Implementing` pass, so a Flow A spec can be folded.
- **The hub status was never advanced.** #945 created the implementation issues but did not move the hub's `Status` (or the index row's Status column) from `Ready` to `Implementing`, as the lifecycle requires ("The issue that creates them sets it").

The preflight reads the hub from the base ref (`origin/main`), so this has to land on main before #946 runs.

## Solution
- Change the preflight's status check so that `Ready` and `Implementing` pass and every other value fails: `Drafting`, a missing `Status`, and any unrecognized value. Replace the single `FOLDABLE_STATUS` constant with a set of the two foldable statuses.
- Update the failure message to `Status is <value|missing>; only Ready or Implementing can be folded`, and update every spec that pins the old text.
- Set `- **Status:** Implementing` in `docs/agents/specs/spec-first-split-flow/specs.md` and the Status column of its row in `docs/agents/specs.md`, in the same PR.

## Acceptance criteria
- `arcanum/_lib/spec_fold_check.sh <repo> docs/agents/specs/spec-first-split-flow/specs.md 946` prints `STATUS=pass` on main.
- Specs cover `Ready` passing, `Implementing` passing and `Drafting` failing.
- `spec_fold_check` fails with `FAIL=status: Status is Drafting; only Ready or Implementing can be folded` for a `Drafting` hub, and likewise for a missing or unrecognized `Status`.

## Decisions

### Scope boundaries
In scope: `core/lib/utils/spec-hub/SpecFoldPreflight.js`, its specs (`core/spec/lib/utils/spec-hub/SpecFoldPreflight_spec.js`, `core/spec/lib/commands/shared/SpecFoldCheck_spec.js`), a one-line wording tweak to the Status row of `docs/agents/specs/spec-first-split-flow/fold.md`, and the two hub status edits (the hub's `Status` bullet and the index row).

Out of scope: any change to the fold flow itself (that is #946), the lifecycle text in `docs/agents/specs.md` and `arcanum/migrations/repos/next/004.instructions.md` (both already say `Ready` or `Implementing`, never `Drafting`), and `docs/agents/specs/spec-first-split-flow/testing.md` (already lists both as allowed).

### Unknown or missing Status
Allowlist, not denylist. Only `Ready` and `Implementing` pass; `Drafting`, a missing `Status` and an unrecognized value (typo, wrong case) all fail. This keeps today's refusals for `nonsense` and missing, so a malformed hub can never fold by accident. `fold.md` row "Status" is reworded so that it says `Ready` and `Implementing` pass and anything else fails, which stays consistent with `testing.md`. Matching stays exact, as it is today.

### Failure message
`Status is <value|missing>; only Ready or Implementing can be folded`. Single line, still passed through `SpecDialogueMenu.clean`. The `FAIL=` format of `spec_fold_check` is otherwise unchanged.

### Alternative solutions
- Fix only the code and leave the hub at `Ready`: rejected, because the issue that creates the implementation issues is meant to advance the hub (`docs/agents/specs.md`: "The issue that creates them sets it"), and #945 did not. The hub edit stays in this PR.
- Fix only the hub (set `Implementing`) and leave the code as is: rejected, because the code would still contradict the contract and a Flow A spec (never `Implementing`) could never be folded.
- Denylist `Drafting` only: rejected, see above.

### Edge cases
- The preflight reads the hub from the base ref (`origin/main`), so `STATUS=pass` can only be observed once this PR is merged. Before merge, correctness is covered by the unit specs; the acceptance command is run on main after the merge, before #946 starts.
- Status stays an exact-string match (`Ready`, `Implementing`); no trimming beyond what `SpecHubMetadata` already does.

### Backward compatibility
Strictly widens what folds (`Ready` now passes); nothing that passed before now fails. The only consumer is `spec_fold_check` (and `--verify`, which does not look at `Status`). The failure text changes, so any fixture asserting the old text changes with it.

### Testing strategy
In `SpecFoldPreflight_spec.js`: `Ready` passes, `Implementing` passes, `Drafting` fails, an unrecognized value fails, a missing `Status` fails, all with the new message. In `SpecFoldCheck_spec.js`: update the two fixtures that carry the old message. The existing `Drafting` case at the multi-failure test (line ~264) moves to the new message.

### Migration
None. This is a code and docs fix inside this repo; no config shape or file move, and the per-repo contract text in `next/004.instructions.md` is already correct.

### Performance, security and script-driven interaction
Not applicable. No new prompt, no new script, no extra git call. The allowlist is the safer direction for the only security-relevant aspect (refusing malformed hubs).

### New root-level folder
No.
