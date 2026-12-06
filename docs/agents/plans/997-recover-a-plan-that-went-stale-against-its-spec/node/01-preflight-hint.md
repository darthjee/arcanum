# Change the preflight hint

The hint `; delete <plan_dir>/ and re-plan` becomes `; run /plan-issue <issue_id> to re-plan or re-stamp` (contract 3). `SpecPreflight.#changed` takes the issue id instead of the plan directory, and `run` passes `issueId`. Drop the trailing-slash stripping, which only existed for the old hint. Update the class doc comment if it mentions the hint.

Update every expectation of the old text: the `changed()` helper in `SpecPreflight_spec.js` and its inline literal (around line 210), and the stdout literal in `specPreflightEngineDispatch_spec.js`.

## Files to Change
- `core/lib/commands/shared/SpecPreflight.js` — the new hint, built from the issue id.
- `core/spec/lib/commands/shared/SpecPreflight_spec.js` — expectations for the new hint.
- `core/spec/bin/specPreflightEngineDispatch_spec.js` — expected stdout for the new hint.
