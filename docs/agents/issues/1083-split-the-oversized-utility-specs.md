# Issue: Split the oversized utility specs

## Description

Part of #1079. Six utility spec files in `core/` are too big.

### Files

Paths are relative to `core/`. Owner: `node`.

| Lines | Path |
| --- | --- |
| 601 | `spec/lib/utils/github/IssueClient_spec.js` |
| 453 | `spec/lib/utils/spec-hub/SpecHubPointer_spec.js` |
| 383 | `spec/lib/utils/spec-hub/SpecResolver_spec.js` |
| 326 | `spec/lib/utils/config/KeyRegistryDefaults_spec.js` |
| 314 | `spec/lib/utils/config/NamespacedBooleanKeyConfig_spec.js` |
| 307 | `spec/lib/utils/spec-hub/SpecFoldPreflight_spec.js` |

## Problem

The files have 307 to 601 lines, which makes them hard to read and maintain, and they repeat setup and helpers.

## Expected Behavior

- Each resulting file is under 300 lines, including the support files this issue creates or grows.
- No production code changes.
- The same test cases still run and pass, with no drop in coverage.

## Solution

- Split them into smaller files.
- Extract common code into factories.
- Extract common behavior into support.

### Scope

- In: the six files above, the new support files they need, small changes to the existing support files named under "Reuse", and the two docs that name `KeyRegistryDefaults_spec.js` (`docs/agents/architecture/shared-state-and-configuration.md` and `docs/agents/architecture/config-keys.md`).
- Out: production code, every other spec (including others that define their own spec-hub pointer helper), and reorganising support files that are already over 300 lines.

### Layout

Each original file becomes a directory named after it (without `_spec.js`), holding one `<concern>_spec.js` per group of `describe` blocks, as done in #1080, #1081 and #1082. This applies to all six files, including those only slightly over 300 lines, so that the layout is consistent.

Suggested grouping (may be adjusted while implementing, within the line limit):

| Directory | Spec files (by concern) |
| --- | --- |
| `IssueClient/` | reading issues (`getIssue`, `getParent`, `getBlockedBy`); `addBlockedBy`; search and listing (`searchOpenIssuesUpdatedSince`, `listOpenIssues`, `listIssueComments`); write operations; write error handling |
| `SpecHubPointer/` | parse format and value rules; parse validation and placement; parse fences; `format` and `insert` |
| `SpecResolver/` | pointer and ready/hub states; invalid parts, directory hubs and symlinks; absent, unreadable and git history |
| `KeyRegistryDefaults/` | coverage check, Node defaults and `arcanum-split-issue` keys; shell defaults |
| `NamespacedBooleanKeyConfig/` | file routing; `get`; `set` and `toggle` |
| `SpecFoldPreflight/` | clean spec, open pointers and operational errors; fold map, files, destinations, status and fold issue |

### Factories

Setup used by the specs of one original file goes in a new factory under `spec/support/factories/`. Factories that need Jasmine hooks follow the `splitIssueCommandFixture.js` pattern: they register the hooks and return a state object.

- `IssueClient`: client construction and the paged `fetch` fake used by both listing blocks.
- `SpecHubPointer`: the `pointer`, `body` and `matchOf` helpers and the hub path constants. `pointer` is also used by the `SpecResolver` and `SpecFoldPreflight` specs, which each have an identical copy today.
- `SpecResolver`: the temp repo lifecycle, `write`, `link` and `hubWith`.
- `KeyRegistryDefaults`: the Node cases in one factory, and the shell cases with their fake `gh`/`curl`/`sleep` harness in another. The header comment of the spec moves to the factories.
- `NamespacedBooleanKeyConfig`: the temp dir, stub registry and config, `writeJson`, `readJson`, and one builder for the config with no global location, which is built twice today.
- `SpecFoldPreflight`: `hubText`, the preflight world and its helpers, in a new file distinct from `specPreflightFixture.js`.

No new shared examples are expected: add one in `spec/support/sharedExamples/` only if a behavior ends up asserted by more than one spec file and can keep the same full spec names.

### Reuse

Existing support is used before anything new is written:

- `REPO`, `TOKEN` and the spy-backed context of `factories/githubClient.js` (export its context builder) replace the local ones in the `IssueClient` spec.
- `TOPIC` and `HUB` of `factories/specTopic.js` replace the local constants of the `SpecResolver` and `SpecFoldPreflight` specs; update its header comment.
- `loadFixture`, `createRepoContextMock`, `createSpecRepo`, `captureRejection`, `tempDir.js` and `REPO_ROOT` from `runCommand.js`.

Alternatives rejected:

- Flat sibling files with a common prefix, which would crowd directories shared with other specs.
- Only moving helpers out without splitting the files that are just over 300 lines, which would be inconsistent with the sibling issues.

### Edge cases

- Specs run in random order, so each new file sets up and tears down its own fixtures and shares no mutable state at module level.
- `describe` titles (including the top-level one) repeat across the new files, so that full spec names do not change.
- The `KeyRegistryDefaults` check that every registry key with a default is covered must still see both the Node and the shell cases.
- The isolation of the shell cases (fake `HOME`, `CLAUDE_CONFIG_DIR` and `PATH`) and their 30 s timeout are kept.
- The unreadable-file specs still skip when run as root.
- New files keep the `_spec.js` suffix, so that `spec/support/jasmine.json` still picks them up.
- Relative imports and repo-root resolution account for the extra directory level.

### Testing

- Compare the sorted list of full spec names before and after: it must be identical.
- `yarn test` and `yarn lint` pass in `core/`, and the c8 coverage summary does not drop.

### Compatibility, performance, security and migration

- Test-only change: no behavior, config or data shape changes, so no migration.
- No new root folder, and nothing new prompts the user.
- Fake `fetch`, `gh` and `curl` keep being used, so no spec gains network access.

## Benefits

Smaller specs with shared factories and support are easier to read, review and extend.
