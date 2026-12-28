# SpecDialogue

Split `spec/lib/commands/shared/SpecDialogue_spec.js` (841 lines).

First create `spec/support/factories/specTopic.js`, shared with step 02: `TOPIC`, `HUB`, `PART_A`, `PART_B`, `HUB_CONTENT`, `POINTER`, `output(...lines)` and a `seedSpec(repo)` helper that writes the hub and both parts and commits `add spec`.

Then move the rest of the setup (spies, `call`, `discuss`, `noTty`, `commitAt`, the delete and rename helpers, `createSpecRepo` hooks) into `specDialogueFixture.js`. `commitAt` still deletes `GIT_COMMITTER_DATE` in a `finally`. `call` uses `commandResult` from `specDrivenWorld.js`. Constants used by one group only stay in that spec.

## Files to Change

- `spec/support/factories/specTopic.js` — new
- `spec/support/factories/specDialogueFixture.js` — new
- `spec/lib/commands/shared/SpecDialogue/ready_and_deleted_spec.js` — nothing to decide, deleted spec
- `spec/lib/commands/shared/SpecDialogue/partial_and_renamed_spec.js` — partial, renamed
- `spec/lib/commands/shared/SpecDialogue/pointer_and_flags_spec.js` — invalid pointer, re-invocation flags
- `spec/lib/commands/shared/SpecDialogue/split_and_no_tty_spec.js` — split context, without a TTY
- `spec/lib/commands/shared/SpecDialogue/options_and_controls_spec.js` — options parity, dismissal, control characters
- `spec/lib/commands/shared/SpecDialogue/failures_spec.js` — push, resolver/fetch and usage errors
- `spec/lib/commands/shared/SpecDialogue_spec.js` — delete
