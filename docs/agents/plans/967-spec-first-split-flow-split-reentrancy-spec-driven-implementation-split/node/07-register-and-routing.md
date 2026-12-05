# Register commands and routing specs

Register `arcanum-split-issue-spec-split-mode` and `arcanum-split-issue-spec-coverage` in `core/lib/core/commands.js`, next to the `spec-flow-*` entries (`method: 'run'`, `context: 'repo'`), and add them to the header comment that lists the native-only commands.

Add one bin-level routing spec per new shim, covering every `engine.mode`. Mirror `ArcanumSplitIssueSpecFlowLinkEngineDispatch_spec.js`: native-only, docker with `--needs=global-config,gh`, and `HOME` forwarded. List both commands in `core/spec/lib/core/commands_spec.js`.

Both routing specs depend on the scripter's shims (`arcanum-split-issue/scripts/spec_split_mode.sh`, `spec_coverage.sh`). Use the shim names from plan.md.

## Files to Change
- `core/lib/core/commands.js` — two registry entries and the header comment.
- `core/spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecSplitModeEngineDispatch_spec.js` — new.
- `core/spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecCoverageEngineDispatch_spec.js` — new.
- `core/spec/lib/core/commands_spec.js` — list both.
