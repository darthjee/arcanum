# Node Plan: Split the oversized arcanum-split-issue command specs

Main plan: [plan.md](plan.md)

## Overview
Each original spec becomes a directory named after it (without `_spec.js`), holding `<concern>_spec.js` files. Setup used by one original file goes in a new factory under `core/spec/support/factories/`.

## Context
Part of epic #1079; #1080 set the layout. All paths below are relative to `core/`, and `<dir>` is `spec/lib/commands/arcanum-split-issue`.

Before changing anything, record the sorted list of full spec names (a small Jasmine reporter passed with `--reporter=`, written outside the repo) and the c8 coverage summary of `yarn test`.

Rules for every step:

- Keep every `describe` and `it` title, including the top-level one, so full spec names do not change. Copy test bodies verbatim.
- Imports gain one `../`.
- Factories that need hooks follow `spec/support/factories/splitIssueCommandFixture.js`: call it inside `describe`, register the hooks, return a state object. No mutable module-level state. Public functions need JSDoc.
- Every new file is under 300 lines. Delete the original once its cases are moved.
- One commit per step.

## Steps

- [01 — Split SplitManifest spec](node/01-split-manifest.md)
- [02 — Split the flow draft spec](node/02-split-flow-draft.md)
- [03 — Split the flow link spec](node/03-split-flow-link.md)
- [04 — Split the flow prompt spec](node/04-split-flow-prompt.md)
- [05 — Split the spec coverage spec](node/05-split-spec-coverage.md)

## CI Checks
- `core/`: `yarn test` (CI job: `test`)
- `core/`: `yarn lint` (CI job: the `core` lint job in `.circleci/config.yml`)

## Notes
- No behavior is asserted by more than one original spec in a way that needs a new shared example; add one under `spec/support/sharedExamples/` only if the split shows real repetition.
- After the last step, the spec name list must be identical to the baseline and coverage must not drop.
- Out of scope: other specs that duplicate the same world setup, and support files already over 300 lines.
