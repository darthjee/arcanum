# Plan: Spec-first split flow: fold preflight accepts Ready, and the hub moves to Implementing

Main plan: [plan.md](plan.md)

## Overview
`core/lib/utils/spec-hub/SpecFoldPreflight.js` only accepts `Implementing` as a foldable `Status`, contradicting `fold.md` and `docs/agents/specs.md`. Change it to an allowlist of `Ready` and `Implementing`, update the message and specs, and set the hub and index row to `Implementing`. `node` owns the whole change: the code is in `core/`, and the docs it touches describe that code (`node` owns the `docs/agents/` updates for what it builds).

## Context
`spec_fold_check` reads the hub from the base ref (`origin/main`), so the hub edit has to be merged before #946 runs; `STATUS=pass` for the acceptance command is observable only on main after the merge. The decisions (allowlist, message wording, scope) are in the issue's `## Decisions` section.

## Implementation Steps

### Step 1 — Preflight allowlist, message and specs
In `core/lib/utils/spec-hub/SpecFoldPreflight.js`:
- Replace `FOLDABLE_STATUS = 'Implementing'` (and its doc comment) with a set, `FOLDABLE_STATUSES = new Set(['Ready', 'Implementing'])`.
- In `#status`, pass when `FOLDABLE_STATUSES.has(status)`; otherwise fail with `Status is ${status || 'missing'}; only Ready or Implementing can be folded` (still through `#fail`/`SpecDialogueMenu.clean`). Matching stays exact.

In `core/spec/lib/utils/spec-hub/SpecFoldPreflight_spec.js` (`describe('status')`, ~line 225):
- Add a passing case for `Ready` and for `Implementing` (no `status:` failure).
- Keep the refusal cases for `Drafting` and `nonsense` and the missing `Status` case, with the new message `only Ready or Implementing can be folded`.
- Update the expectation in `several failures` (~line 264) to the new message.

In `core/spec/lib/commands/shared/SpecFoldCheck_spec.js` (lines 80 and 91): update the stubbed detail and the expected `FAIL=` line to the new wording, so the fixtures match what the preflight now emits.

### Step 2 — Docs and hub status
- `docs/agents/specs/spec-first-split-flow/fold.md` (Status row of the preflight table, line ~52): reword so `Ready` and `Implementing` pass and any other value (`Drafting`, missing, unrecognized) fails. Keep it consistent with `testing.md`, which already lists both as allowed, and leave `testing.md` and `docs/agents/specs.md`'s lifecycle text untouched.
- `docs/agents/specs/spec-first-split-flow/specs.md` line 3: `- **Status:** Implementing`.
- `docs/agents/specs.md` line 108: the Status column of the Spec-first split flow row, `Ready` to `Implementing`.

## Files to Change
- `core/lib/utils/spec-hub/SpecFoldPreflight.js` — allowlist of foldable statuses and the new failure message.
- `core/spec/lib/utils/spec-hub/SpecFoldPreflight_spec.js` — `Ready`/`Implementing` pass; `Drafting`/unrecognized/missing fail with the new message.
- `core/spec/lib/commands/shared/SpecFoldCheck_spec.js` — fixtures use the new message.
- `docs/agents/specs/spec-first-split-flow/fold.md` — reword the Status row.
- `docs/agents/specs/spec-first-split-flow/specs.md` — `Status` to `Implementing`.
- `docs/agents/specs.md` — index row Status to `Implementing`.

## CI Checks
- `core/`: `make core-check` (`core-lint` runs `yarn lint`, `core-test` runs `yarn test`) (CI job: `test`)

## Notes
- Out of scope: the fold flow itself (#946), the lifecycle text in `docs/agents/specs.md` and migration `next/004`, and `testing.md`; no migration is needed.
- After merge, run `arcanum/_lib/spec_fold_check.sh <repo> docs/agents/specs/spec-first-split-flow/specs.md 946` on main and confirm `STATUS=pass` before starting #946.
- The hub and fold.md edits are inside `docs/agents/specs/`, which the fold itself later removes; no conflict, since #946 runs after this lands.
