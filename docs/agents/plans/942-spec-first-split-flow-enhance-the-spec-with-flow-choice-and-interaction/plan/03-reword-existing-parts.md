# Reword the existing parts

- `flows.md`, "Where the question lives": the checklist is guidance only; opting out is `arcanum-split-issue.ask_spec_flow`; link `interaction.md` instead of the open point.
- `dialogue.md`, "Interaction mechanics": link `interaction.md`.
- `reentrancy.md`: link `interaction.md`; the label-without-pointer prompt runs through `spec_dialogue.sh --context split`.
- `migration.md`, Approach and the `next/003` amendment: checklist is guidance only, opting out through the config key, including the planned wording of the `next/003.instructions.md` Specs bullet and the `/init-claude` seed.
- `acceptance.md`: add the three new criteria (question skipped when `ask_spec_flow: false`; single `AskUserQuestion` fallback without a TTY; `auto-plan-issue` never prompts).
- Check that no part still defers to #942 or calls the checklist an override or opt-out.

## Files to Change

- `docs/agents/specs/spec-first-split-flow/flows.md`
- `docs/agents/specs/spec-first-split-flow/dialogue.md`
- `docs/agents/specs/spec-first-split-flow/reentrancy.md`
- `docs/agents/specs/spec-first-split-flow/migration.md`
- `docs/agents/specs/spec-first-split-flow/acceptance.md`
