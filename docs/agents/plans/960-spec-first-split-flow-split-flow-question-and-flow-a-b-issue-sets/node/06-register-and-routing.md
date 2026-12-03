# Register the commands and add the routing specs

- Register the three commands in `core/lib/core/commands.js` with `context: 'repo'`, next to the existing `arcanum-split-issue-*` entries, and update the header comment that lists the native-only entrypoints.
- Add one bin-level routing spec per shim, named `<camelName>EngineDispatch_spec.js`, covering every `engine.mode`. Use the existing shared examples (`engineDispatchRouting`, `ghEngineDispatchRouting`, `invocationLogRouting`, `remoteEngineDispatchRouting`). The `host-only` prompt shim must always run on the host.
- Run `make core-check`.

## Files to Change

- `core/lib/core/commands.js` — three new entries plus the header comment.
- `core/spec/bin/arcanumSplitIssueSpecFlowPromptEngineDispatch_spec.js` — new routing spec.
- `core/spec/bin/arcanumSplitIssueSpecFlowDraftEngineDispatch_spec.js` — new routing spec.
- `core/spec/bin/arcanumSplitIssueSpecFlowLinkEngineDispatch_spec.js` — new routing spec.
