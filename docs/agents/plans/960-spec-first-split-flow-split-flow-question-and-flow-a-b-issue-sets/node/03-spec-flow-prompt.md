# spec-flow-prompt command

Implement `arcanum-split-issue-spec-flow-prompt`. Model it on `NextStepPrompt.js`: inject `env`, `ttyFactory` and `stderr`, have `evaluate()` return `{stdout, stderr, exitCode}`, and have `run()` throw `DispatchFailure` on any non-zero exit. Use `SplitFlowConfig` for the config and `SplitManifest` for recording. The contract is in [plan.md](../plan.md#shared-contracts).

- **Prompt mode:**
  - Resolve the config.
  - If `ask_spec_flow=false` and `spec_flow` is valid: print `FLOW=`/`SOURCE=<tier|default>` without opening the TTY, record the flow, exit `0`.
  - Otherwise, open the TTY with the menu `specs-first` (Flow A), `specs-inline` (Flow B), `none` (Flow C), `chat`, with the default pre-selected. When `spec_flow` was invalid, that default is `none`.
    - An answer prints `FLOW=`/`SOURCE=prompt`, records the flow and exits `0`.
    - `chat` exits `3`.
    - No TTY exits `4` with `FALLBACK=chat`, `DEFAULT=` and one `OPTION=<choice>` line per option (ids only, as `SpecDialogue` does), built from the **same** option table as the TTY menu.
    - EOF, Ctrl-D, a closed TTY or SIGINT exit `130` with nothing on stdout and nothing recorded.
- The command must tell "invalid `spec_flow`" apart from "unset". `SplitFlowConfig` currently returns `specFlowTier: 'default'` for both. Add an `invalid` flag, or an equivalent, to its result without changing its existing fields.
- **`--recorded`:** read the manifest and print `FLOW=` and `HUB=` (empty when absent). No config read, no TTY.
- **`--set <flow>`:** validate, record and print `FLOW=`. Invalid exits `2`.
- The prompt shows no issue-derived strings.

Command spec (`FakeTty`, `isolatedGlobalConfig`):

- No config: prompts with `none` pre-selected (spec #8).
- `ask_spec_flow: false` set at the local, repo and global tiers, and at the default: `FLOW=` plus the matching `SOURCE=`, and `FakeTty` never read (spec #9).
- Exit `4`: the `OPTION=` lines equal the rendered TTY options, through `registerNoTtyOptionParity` (spec #10, split half).
- Invalid `spec_flow`: warns and asks, even with `ask_spec_flow: false`. With no TTY that is exit `4`.
- Non-boolean `ask_spec_flow`: counts as `true`.
- EOF and SIGINT: exit `130`, manifest untouched.
- `--recorded` and `--set`, including the invalid enum.

## Files to Change

- `core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt.js` — new command.
- `core/lib/utils/config/SplitFlowConfig.js` — expose whether `spec_flow` was invalid (additive).
- `core/spec/lib/utils/config/SplitFlowConfig_spec.js` — cover the new flag.
- `core/spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt_spec.js` — new command spec.
- `core/spec/support/sharedExamples/noTtyOptionParity.js` — add the flow menu's labels to `LABEL_CHOICES` (the example itself exists since #962).
