# Write the interaction part

Create `interaction.md` in the existing part style (`# Title`, `Hub:` line, short bulleted sections) with four sections taken from the issue's `Solution`:

- Flow choice persistence: derived, never stored, with the rejected alternatives.
- Config keys: `arcanum-split-issue.spec_flow` and `arcanum-split-issue.ask_spec_flow` (type, values, default, tiers, `default_tier`), semantics, precedence, setup wizard, no migration, and the checklist as guidance only.
- The split's flow question: `arcanum-split-issue/scripts/spec_flow_prompt.sh`, ownership, output contract, when it runs, rejected alternatives and edge cases.
- The resolver dialogue: `arcanum/_lib/spec_dialogue.sh`, flow, actions, choices, output contract, `--context split`, automation and edge cases.

Also record, where they apply, that both scripts are native-only (with rejected alternatives), the backward compatibility, security and migration notes, and the divergence from #938.

## Files to Change

- `docs/agents/specs/spec-first-split-flow/interaction.md` - new part.
