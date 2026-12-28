# Update references and verify

- Point the old file names at the new directory in `docs/agents/architecture/docker-engine.md` ("Dispatch-level specs") and in the header comment of `spec/support/factories/engineDispatchDockerSetup.js`. Keep that file's line count unchanged.
- Run the baseline reporter again: the sorted full spec names and statuses must be identical.
- `yarn test` and `yarn lint` pass, and coverage does not drop.
- Every new or grown file is under 300 lines (`wc -l`).

## Files to Change
- `docs/agents/architecture/docker-engine.md` — new spec path.
- `spec/support/factories/engineDispatchDockerSetup.js` — header comment only.
