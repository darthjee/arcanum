# Node Plan: Split the oversized utility specs

Main plan: [plan.md](plan.md)

## Overview
Each original `<Name>_spec.js` becomes a `<Name>/` directory of `<concern>_spec.js` files, with setup in `core/spec/support/factories/`. All paths below are relative to `core/` unless they start with `docs/`.

## Context
Follows the layout of #1080, #1081 and #1082. Rules for every step:

- Every resulting spec and support file is under 300 lines.
- `describe` and `it` titles are unchanged, including the top-level `describe`.
- Each file sets up and tears down its own fixtures; no mutable state at module level. Factories that need Jasmine hooks register them and return a state object (see `splitIssueCommandFixture.js`).
- Relative imports gain one `../`.
- No production code changes.

Before the first step, save the sorted list of full spec names (a temporary reporter outside the repo that prints `result.fullName`, passed with `--reporter=`) and the c8 coverage summary. They are compared in the last step.

## Steps

- [01 — Spec hub pointer factory and SpecHubPointer](node/01-spec-hub-pointer.md)
- [02 — SpecResolver and SpecFoldPreflight](node/02-resolver-and-preflight.md)
- [03 — IssueClient](node/03-issue-client.md)
- [04 — Config specs](node/04-config-specs.md)
- [05 — Docs and verification](node/05-docs-and-verification.md)

## CI Checks
- `core`: `yarn test` (CI job: `test`)
- `core`: `yarn lint` (CI job: `checks`)

## Notes
- The groupings are suggestions; adjust them if a file would exceed 300 lines.
- No new shared examples are expected. Add one only if a behavior ends up asserted by more than one spec file with unchanged full spec names.
