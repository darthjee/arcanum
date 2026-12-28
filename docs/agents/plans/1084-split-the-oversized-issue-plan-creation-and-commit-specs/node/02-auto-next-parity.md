# Split the auto-next parity spec

Move the `World` class, `normalizeUsage`, `inBoth`, `runBoth` and the constants shared by the new files into a factory that registers the `beforeEach`/`afterEach` hooks and returns a state object, as `splitIssueCommandFixture.js` does. Keep the header comment describing the contract with the factory.

## Files to Change
- `core/spec/bin/autoPlanIssueAutoNextParity_spec.js` — replaced by a directory: usage errors and wrong branch, auto key not enabled, auto and clear keys
- `core/spec/support/factories/autoPlanIssueAutoNextWorld.js` — new
