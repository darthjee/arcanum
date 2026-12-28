# Split SplitManifest spec

Move the top-level `describe` blocks into five files. Each block under `describe('SplitManifest')` keeps that wrapper with its `splitIssueCommandFixture()` and `manifest` setup; if that setup repeats enough, put it in `spec/support/factories/splitManifestSetup.js`. Keep using `captureRejection`.

## Files to Change

- `spec/lib/commands/arcanum-split-issue/SplitManifest_spec.js` — delete
- `spec/lib/commands/arcanum-split-issue/SplitManifest/read_and_flow_spec.js` — file path case, `SPEC_TYPES`, `#read`, `#setFlow`, `#setHub`
- `spec/lib/commands/arcanum-split-issue/SplitManifest/set_type_and_delete_spec.js` — `#setType`, `#delete`
- `spec/lib/commands/arcanum-split-issue/SplitManifest/spec_driven_spec.js` — `#read with the spec-driven fields`, `#setMode`, spec-driven `#setType`/`#setHub`, coverage, `#addEdge`
- `spec/lib/commands/arcanum-split-issue/SplitManifest/validation_spec.js` — `isSpecFlow`, `typeProblem`, `validateSetShape`, `blockedByEdges`
- `spec/lib/commands/arcanum-split-issue/SplitManifest/spec_driven_validation_spec.js` — `isSpecDriven`, spec-driven `typeProblem`/`validateSetShape`, `specDrivenEdges`
- `spec/support/factories/splitManifestSetup.js` — new, only if needed
