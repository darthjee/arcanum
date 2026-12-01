# Node Plan: Spec-first split flow: spec contract in docs/agents/specs.md

Main plan: [plan.md](plan.md)

## Shared contracts

node consumes the final `docs/agents/specs.md` (architect) and `init-claude/templates/specs.md` (skill-writer), and enforces:

- **Contract prefix**: the content up to and including the newline ending the first `| --- | --- | --- |` line after the `## Active specs` line. Both files' prefixes are byte-identical.
- **Empty template index**: the template equals its prefix exactly (its separator row's newline is the final byte).
- **Headings**: `## Pipeline specs` exactly once, before `## Active specs`, with `### Hub fields`, `### Fold map`, `### Lifecycle`, `### Status` in that order between them. All matching is line-anchored and exact.

## Implementation Steps

### Step 1 — Add `specsContractTemplate_spec.js`
Create `core/spec/release/specsContractTemplate_spec.js`, a repo-invariant spec (already picked up by the `release/**/*_spec.js` glob in `core/spec/support/jasmine.json`; no Docker suite change). Follow the style of `core/spec/release/buildReleaseZipList_spec.js` and `core/spec/bin/migrationsSpecsIndex_spec.js`: import `REPO_ROOT` from `../support/utils/runCommand.js`, read both files with `readFile(..., 'utf8')`, and keep a header comment naming issue #957 and what the spec guards.

Write a small helper (JSDoc-typed, per the lint config) that returns the contract prefix of a text, or fails clearly when `## Active specs` or its separator row is missing. Then:

1. **Sync**: `contractPrefix(repoSpecs)` equals `contractPrefix(template)`. On failure the message should point at the first differing line to make drift easy to fix.
2. **Empty template index**: `template === contractPrefix(template)`.
3. **Migration marker**: in the template, `^## Pipeline specs$` (multiline) matches exactly once and before `^## Active specs$`; the four `### ...` headings each appear once between those two headings, in order. Match whole lines so `## Lifecycle` / `### Lifecycle` and `### Status` / body text are never confused. Because of (1), checking the template is sufficient, but asserting on both files is cheap and fine.

## Files to Change
- `core/spec/release/specsContractTemplate_spec.js` — new spec.

## CI Checks
- `core/`: `make core-check` (lint + tests; CI jobs: `test`, `checks`)

## Notes
- `core/spec/bin/migrationsSpecsIndex_spec.js` stays unchanged.
- Run the new spec against the current tree first to confirm it fails on the existing drift, then pass once architect and skill-writer have landed their changes.
