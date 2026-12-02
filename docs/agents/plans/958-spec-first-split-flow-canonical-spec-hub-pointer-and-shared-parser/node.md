# Plan: Spec-first split flow: canonical spec-hub pointer and shared parser

Issue: [958-spec-first-split-flow-canonical-spec-hub-pointer-and-shared-parser.md](../../issues/958-spec-first-split-flow-canonical-spec-hub-pointer-and-shared-parser.md)

## Overview
Build the shared pointer module that the resolver (#961), the push guard (#964), the split emitters (#960) and the fold preflight (#968) will import. Consumers come later; this issue ships the library, its specs and the spec amendment only. It adds no dispatch command and no shell shim.

## Context
- The source of truth is `docs/agents/specs/spec-first-split-flow/pointer.md`. The issue's "Design" section fixes the API, the rules and the `reason` values. Follow it exactly.
- The module is pure string processing: it does no `fs`, git or network access.
- The repo's conventions apply: ES module, a default-exported class with static methods (as in `core/lib/utils/issue/Tags.js`), JSDoc on every export (`eslint-plugin-jsdoc`), and Jasmine specs under `core/spec/lib/...` mirroring `core/lib/...`.

## Steps

- [01 — The parse function](node/01-parse.md)
- [02 — The format and insert helpers](node/02-format-and-insert.md)
- [03 — The kebab-case topic rule in pointer.md](node/03-pointer-md-topic-rule.md)

## CI Checks
- `core`: `make core-test` / `cd core && yarn test` (CI job: `test`)
- `core`: `make core-lint` / `cd core && yarn lint`, plus `yarn duplication` (CI job: `checks`)

## Notes
- `core/lib/utils/spec-hub/` is a new subfolder under `core/lib/utils/`, not a root-level folder, and `node` owns it. It is not named `spec/`, so the release-zip guard against dev-only `spec/` folders never confuses it with a test tree.
- Keep every regex anchored and free of nested quantifiers. A hostile issue body must not cause catastrophic backtracking.
- `parse` returns facts, never warning messages. Turning `canonical: false` and `extra[]` into `warnings[]` entries is #961's job.
- `insert` never looks for existing matches. Deciding whether to insert is the caller's job (#964, #960).
