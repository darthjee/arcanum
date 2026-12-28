# Split the flow prompt spec

Create `splitIssueSpecFlowPromptSetup.js` with `writeConfig`, `call`, `manifest`, `stderrText`, the fixture, `isolateGlobalConfig()` and the `afterEach` that removes the global config. `call` wraps `commandResult` and adds `tty` to its result.

## Files to Change

- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt_spec.js` — delete
- `spec/support/factories/splitIssueSpecFlowPromptSetup.js` — new
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt/prompt_mode_spec.js` — prompt mode, dismissal
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt/config_spec.js` — `ask_spec_flow=false`, invalid config
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt/no_terminal_spec.js` — no terminal
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt/flags_spec.js` — `--recorded`, `--set`, usage errors
