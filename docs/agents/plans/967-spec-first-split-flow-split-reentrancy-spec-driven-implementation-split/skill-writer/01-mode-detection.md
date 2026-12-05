# Mode detection step in discuss.md

Relies on: [reentrancy.md#mode-trigger](../../../specs/spec-first-split-flow/reentrancy.md#mode-trigger), [reentrancy.md#readiness-gate](../../../specs/spec-first-split-flow/reentrancy.md#readiness-gate) (the label-without-pointer case), [interaction.md#the-split-context](../../../specs/spec-first-split-flow/interaction.md#the-split-context), [interaction.md#edge-cases](../../../specs/spec-first-split-flow/interaction.md#edge-cases).

In `arcanum-split-issue/steps/discuss.md`, insert a new section between step 1 and step 2: **"Detect the split mode"**. Renumber nothing, so existing anchors such as `#24-hub-path-flow-a-or-flow-b-only` keep working. Name it `## 1b. Detect the split mode` or similar.

- Run `../scripts/spec_split_mode.sh "$REPO_PATH" <id> detect`. On exit 1, **fail with** `Spec split mode`.
- If `OVERRIDE=` is printed, tell the user in one line that the recorded flow is overridden by the issue's pointer, and why.
- Branch on `MODE=`:
  - **`normal`:** continue to step 2 unchanged.
  - **`normal_pointer`:** print one line saying the issue carries a spec pointer, so the split is Flow C and every sub-issue gets that pointer. Skip all of step 2 (2.1–2.4) and continue with the discussion. `split.md` handles the pointer copy.
  - **`spec_driven`:** print the mode notice, `spec-driven mode: source of truth is <HUB>`, then follow [spec_driven.md](spec_driven.md) instead of the rest of this file.
  - **`anomaly`:** run `../../arcanum/_lib/spec_dialogue.sh "$REPO_PATH" <id> --context split --implementation-split`, with its full exit contract:
    - add-pointer done → re-run `detect`;
    - `CHOICE=normal_split` → `spec_split_mode.sh ... set normal`, then continue as `normal`;
    - abort, or exit 130 → declined report (`Split of issue #<id> declined: implementation-split label without a spec pointer.`);
    - exit 4 → an `AskUserQuestion` built only from its `OPTION=` lines;
    - exit 1 → **fail with** `Spec dialogue`.

    Never fall back silently.

Update `SKILL.md`'s description and overview to mention the mode detection and the spec-driven mode, with no flag.

## Files to Change
- `arcanum-split-issue/steps/discuss.md` — the new mode-detection section.
- `arcanum-split-issue/SKILL.md` — the description and overview.
