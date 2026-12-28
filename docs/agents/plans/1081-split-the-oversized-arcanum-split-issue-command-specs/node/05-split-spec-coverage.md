# Split the spec coverage spec

Create `splitIssueSpecCoverageSetup.js` with `setup`, `call`, `coverage`, `coverAll`, `writeIssueFile` and the constants, keeping the `beforeEach(setup)` behaviour. Update the header comment naming the old spec in the engine dispatch spec. Then compare the spec name list and coverage with the baseline.

## Files to Change

- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecCoverage_spec.js` — delete
- `spec/support/factories/splitIssueSpecCoverageSetup.js` — new
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecCoverage/mapping_spec.js` — units, cover/waive/uncover, check, usage
- `spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecCoverage/table_and_resolve_spec.js` — table, resolve
- `spec/bin/arcanumSplitIssueSpecCoverageEngineDispatch_spec.js` — header comment
