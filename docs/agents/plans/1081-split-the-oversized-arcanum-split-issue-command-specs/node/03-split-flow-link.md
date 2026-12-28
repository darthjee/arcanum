# Split the flow link spec

Create `splitIssueSpecFlowLinkSetup.js` with `draft`, `link`, `push`, `prepare`, `manifest`, `specLabelAdds` and the constants. It builds the world with `buildSpecDrivenWorld` (replacing the local `buildWorld`) and uses `commandResult` (replacing the local `result`). `world` and `context` live on the returned state so a test can rebuild them with other options. Update the header comment naming the old spec in the engine dispatch spec.

## Files to Change

- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink_spec.js` — delete
- `spec/support/factories/splitIssueSpecFlowLinkSetup.js` — new
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink/end_to_end_spec.js` — Flow A, Flow B
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink/stamp_and_retry_spec.js` — fold number stamp, idempotence, partial failure
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink/spec_driven_spec.js` — `spec-driven mode`
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink/errors_spec.js` — flow none and no manifest, errors, the token case
- `spec/bin/arcanumSplitIssueSpecFlowLinkEngineDispatch_spec.js` — header comment
