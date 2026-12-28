# Node Plan: Split the oversized issue plan, creation and commit specs

Main plan: [plan.md](plan.md)

## Overview
Test-only refactor in `core/spec/`. Every resulting file, including support files, stays under 300 lines, and the sorted list of full spec names is identical before and after.

## Context
The three commit parity specs duplicate their helpers and most cases, and so do the three commit command specs. The auto-next parity spec carries its own `World` class. See the issue for layout, scope and edge cases.

Before changing anything, record the baseline: the sorted full spec names (for example with a temporary Jasmine reporter printing `result.fullName` on `specDone`, kept outside the repo) and the c8 summary.

## Steps

- [01 — Split the commit parity specs](node/01-commit-parity.md)
- [02 — Split the auto-next parity spec](node/02-auto-next-parity.md)
- [03 — Split the commit command specs](node/03-commit-commands.md)

## CI Checks
- `core`: `yarn test` (CI job: `test`)
- `core`: `yarn lint` (CI job: `checks`)

## Notes
- Each new file's top-level `describe` joins the original top-level title with the nested ones, since Jasmine rejects duplicate suite names.
- Do not change `commitCommandFixtures.js`; `AutoFixAllCleanupArtifacts_spec.js` (#1085) and `CoauthorTrailers_spec.js` also use it.
- Compare the baseline spec names and coverage after the last step.
