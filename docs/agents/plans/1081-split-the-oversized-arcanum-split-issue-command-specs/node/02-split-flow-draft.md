# Split the flow draft spec

Create `splitIssueSpecFlowDraftSetup.js` with `call`, `writeDraft`, `record`, `stderrText`, the fixture, the `stderr` spy, the manifest and the shared constants. `call` uses `commandResult` from `specDrivenWorld.js`. The spec-driven block keeps using `installSpecDrivenHub`.

## Files to Change

- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft_spec.js` — delete
- `spec/support/factories/splitIssueSpecFlowDraftSetup.js` — new
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft/hub_spec.js` — `suggest-hub`, `hub`, `usage`
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft/type_spec.js` — `type`
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft/check_spec.js` — `check`
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft/stamp_spec.js` — `stamp`
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft/spec_driven_spec.js` — `spec-driven mode`
