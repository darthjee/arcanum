# Add SplitFlowConfig

Create `core/lib/utils/config/SplitFlowConfig.js` per contract C3. Both keys are read through `ConfigChain#readWithSource` (`shared/lib/config/ConfigChain.js`), so the tier a value came from can be reported. The later split skill prints "the applied flow and the tier it came from" (`interaction.md#semantics`).

Behaviour:
- **`spec_flow`:** absent or null gives `{ specFlow: 'none', specFlowTier: 'default' }`. A value in `SPEC_FLOWS` gives that value and its tier. Any other value (including `""`, non-strings or unknown strings) warns on stderr with the C3 message and falls back to `none` / `default`. This follows `MergeBodyResolver#resolveMode`'s precedent.
- **`ask_spec_flow`:** absent or null gives `true`. A boolean gives itself. Any other value warns with the C3 message and falls back to `true`, the safe direction: the question is asked.
- Inject `configChain` and `stderr` for tests.

Spec `core/spec/lib/utils/config/SplitFlowConfig_spec.js` with a temp repo and an empty `CLAUDE_CONFIG_DIR`, following the existing config specs. Cases:
- no config anywhere: `{ specFlow: 'none', specFlowTier: 'default', askSpecFlow: true }`, which is acceptance #8 at this layer;
- each of local, repo and global winning for `spec_flow`, with the reported tier;
- `local` beating `repo`;
- an invalid enum value warns and falls back;
- a non-boolean `ask_spec_flow` warns and falls back to `true`;
- `ask_spec_flow: false` with `spec_flow` unset gives `none` / `default` / `false`.

## Files to Change
- `core/lib/utils/config/SplitFlowConfig.js` — new reader (C3).
- `core/spec/lib/utils/config/SplitFlowConfig_spec.js` — new spec.
