# Issue: Split the oversized shared command specs

## Description

Part of #1079. Five shared command spec files in `core/` are too big.

### Files

Paths are relative to `core/`. Owner: `node`.

| Lines | Path |
| --- | --- |
| 841 | `spec/lib/commands/shared/SpecDialogue_spec.js` |
| 592 | `spec/lib/commands/shared/PlanRecovery_spec.js` |
| 573 | `spec/bin/nextStepPromptParity_spec.js` |
| 397 | `spec/lib/commands/shared/SpecPreflight_spec.js` |
| 374 | `spec/lib/commands/shared/NextStepPrompt_spec.js` |

## Problem

The files have 374 to 841 lines, which makes them hard to read and maintain, and they repeat setup and behavior.

## Expected Behavior

- Each resulting file is under 300 lines, including the support files this issue creates or grows.
- No production code changes.
- The same test cases still run and pass, with no drop in coverage.

## Solution

- Split them into smaller files.
- Extract common code into factories.
- Extract common behavior into support.

### Scope

- In: the five files above and the new support files they need.
- Out: production code, every other spec (including `spec/bin/specDialogueEngineDispatch_spec.js` and the other engine dispatch specs), and reorganising support files that are already over 300 lines.

### Layout

- Each original file becomes a directory named after it (without `_spec.js`), holding one `<concern>_spec.js` per group of `describe` blocks, as done in #1080 and #1081. For example `spec/lib/commands/shared/SpecDialogue/partial_and_renamed_spec.js` and `spec/bin/nextStepPromptParity/clear_key_spec.js`.
- Setup used by the specs of one original file goes in a new factory under `spec/support/factories/`; behavior asserted by more than one spec goes in `spec/support/sharedExamples/`.
- Factories that need Jasmine hooks follow the `splitIssueCommandFixture.js` pattern: they register the hooks and return a state object.
- Setup shared by `SpecDialogue` and `PlanRecovery` (the spec topic paths, the hub content, seeding the spec into the repo, and the `output(...lines)` helper) goes in one new support module, not in two copies.
- The two identical `byHand` helpers of `SpecPreflight_spec.js` become one, in its factory.
- The two auto-next and clear-key blocks of `nextStepPromptParity_spec.js` share one temp repo setup. The contract described in its header comment moves to the factory's header.

### Reuse

Existing support is used before anything new is written:

- `createSpecRepo` (`specRepo.js`) for the temp git repo.
- `commandResult` (`specDrivenWorld.js`) replaces the local `DispatchFailure` normalising code in the `SpecDialogue` and `PlanRecovery` specs.
- `FakeTty`, `captureRejection`, `tempDir.js`, `runCommand.js` and `registerNoTtyOptionParity`.

Alternative rejected: flat sibling files with a common prefix, which would crowd `spec/bin/` and a directory shared with the other command specs.

### Edge cases

- Specs run in random order, so each new file sets up and tears down its own fixtures and shares no mutable state at module level.
- `describe` titles (including the top-level one) repeat across the new files, so that full spec names do not change.
- New files keep the `_spec.js` suffix, so that `spec/support/jasmine.json` still picks them up.
- Relative imports gain one `../` in the new directories.
- The environment isolation of the parity spec (`CLAUDE_CONFIG_DIR`, `HOME`, `ARCANUM_TTY_DEVICE`, cwd outside the temp repo) is kept, so the developer's global config never leaks in.
- `GIT_COMMITTER_DATE`, set while committing in the `SpecDialogue` specs, is still removed afterwards.

### Testing

- Compare the sorted list of full spec names before and after: it must be identical.
- `yarn test` and `yarn lint` pass in `core/`, and the c8 coverage summary does not drop.

### Compatibility, performance, security and migration

- Test-only change: no behavior, config or data shape changes, so no migration.
- No new root folder, and nothing new prompts the user.
- Fake TTY and fake GitHub collaborators keep being used, so no spec gains network or terminal access.

## Benefits

Smaller specs with shared factories and support are easier to read, review and extend.
