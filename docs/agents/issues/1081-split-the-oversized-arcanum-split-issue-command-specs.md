# Issue: Split the oversized arcanum-split-issue command specs

## Description

Part of #1079. Five `arcanum-split-issue` command spec files in `core/` are too big.

### Files

Paths are relative to `core/`. Owner: `node`.

| Lines | Path |
| --- | --- |
| 751 | `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft_spec.js` |
| 689 | `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink_spec.js` |
| 586 | `spec/lib/commands/arcanum-split-issue/SplitManifest_spec.js` |
| 376 | `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt_spec.js` |
| 302 | `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecCoverage_spec.js` |

## Problem

The files have 302 to 751 lines, which makes them hard to read and maintain, and they repeat setup and behavior.

## Expected Behavior

- Each resulting file is under 300 lines, including the support files this issue creates or grows.
- No production code changes.
- The same test cases still run and pass, with no drop in coverage.

## Solution

- Split them into smaller files.
- Extract common code into factories.
- Extract common behavior into support.

### Scope

- In: the five files above, the new support files they need, and the header comments that name the old files in `spec/bin/arcanumSplitIssueSpecFlowLinkEngineDispatch_spec.js` and `spec/bin/arcanumSplitIssueSpecCoverageEngineDispatch_spec.js`.
- Out: production code, the other specs under `spec/lib/commands/arcanum-split-issue/`, the engine dispatch specs of these commands (beyond the comments above), and reorganising support files that are already over 300 lines.

### Layout

- Each original file becomes a directory named after it (without `_spec.js`), holding one `<concern>_spec.js` per group of `describe` blocks, as done in #1080. For example `spec/lib/commands/arcanum-split-issue/SplitManifest/validate_set_shape_spec.js`.
- This applies to all five files, including the 302-line `ArcanumSplitIssueSpecCoverage_spec.js`, so that the layout is consistent.
- Setup used by the specs of one original file goes in a new factory under `spec/support/factories/`; behavior asserted by more than one spec goes in `spec/support/sharedExamples/`.
- Factories that need Jasmine hooks follow the `splitIssueCommandFixture.js` pattern: they register the hooks and return a state object.

### Reuse

Existing support is used before anything new is written:

- `splitIssueCommandFixture` for the temp repo, and `captureRejection` for rejections.
- `buildSpecDrivenWorld` (`specDrivenWorld.js`) replaces the local `buildWorld` of the flow link spec, which builds the same world and context.
- `commandResult` (same file) replaces the local `DispatchFailure` normalising code in the flow draft, flow link and flow prompt specs.
- `installSpecDrivenHub` (`specDrivenHub.js`) for the fixture hub.

Alternative rejected: flat sibling files with a common prefix, which would crowd a directory shared with the other command specs.

### Edge cases

- Specs run in random order, so each new file sets up and tears down its own fixtures and shares no mutable state at module level. This includes removing the isolated global config written by the flow prompt specs.
- `describe` titles (including the top-level one) repeat across the new files, so that full spec names do not change.
- New files keep the `_spec.js` suffix, so that `spec/support/jasmine.json` still picks them up.
- Relative imports gain one `../` in the new directories.

### Testing

- Compare the sorted list of full spec names before and after: it must be identical.
- `yarn test` and `yarn lint` pass in `core/`, and the c8 coverage summary does not drop.

### Compatibility, performance, security and migration

- Test-only change: no behavior, config or data shape changes, so no migration.
- No new root folder, and nothing new prompts the user.
- Fake GitHub world and fake TTY keep being used, so no spec gains network or terminal access.

## Benefits

Smaller specs with shared factories and support are easier to read, review and extend.
