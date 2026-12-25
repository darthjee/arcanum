# Issue: Run tests on tag pipelines before publishing

## Description
Part of #1039 (one-command release script). A release tag triggers the `release` workflow in `.circleci/config.yml`, which publishes the release zip, the runtime image and `arcanum-cli`. The `test` workflow ignores tags, so nothing is tested again before publishing.

Owner: `infra`.

## Problem
A tag can be published without any check having run on the tagged commit.

## Expected Behavior
- Run the checks of the `test` workflow on `X.Y.Z` tag pipelines.
- Make the publishing jobs require them, so a failing check publishes nothing.
- Keep publishing credentials out of the check jobs (see Credentials below), and keep re-running a release workflow safe.
- Update `docs/agents/architecture/install-and-release.md`.

## Solution
### Pipeline shape

- Keep the two workflows. The `test` workflow stays as it is (it ignores tags), so branch and PR checks keep their names, including the `test` check that the release script (#1039) relies on.
- The `release` workflow also lists the check jobs, reusing the same job definitions, filtered to `X.Y.Z` tags only (branches ignored). Share the filter block with a YAML anchor.
- Checks to run: `test`, `checks`, `mod-checks`, `cli`, `cli-node-floor`, `shared`, `shared-node-floor`, `shell-tests` and `runtime-image`. `coverage-final` is left out (Codacy upload only).
- `build-and-release` requires all of them. `publish-image` and `publish-cli` already require `build-and-release`, so a failing check publishes nothing.
- The Codacy partial upload steps in `test` and `shared` are skipped when `CIRCLE_TAG` is set: the commit was already finalized on `main`.

### Credentials

- `GH_TOKEN` and `DOCKERHUB_*` stay as CircleCI project env vars; no contexts are introduced. CircleCI therefore injects them into every job.
- Each check job unsets them in its first step (through `$BASH_ENV`; the `machine` job `runtime-image` included), so test code does not see them. This guards against accidental use, it is not a security boundary.
- No check job gets a new credential or context. Fix the `.circleci/config.yml` comment on `shell-tests`, which says no publish credentials reach the tests.

### Alternatives considered

- **One workflow for branches and tags.** No duplicated job list, but it renames or muddles the `test` workflow and changes what PR checks look like. Rejected.
- **Make `release` require the `test` workflow.** Not possible: `requires` only works inside one workflow.
- **Trust the CI run on `main`.** A tag can point at any commit, so nothing guarantees it was tested. Rejected.

### Edge cases and re-runs

- Check jobs have no side effects, so "Rerun workflow from failed" stays safe. `build-and-release` and `publish-cli` are idempotent; `publish-image` still refuses to overwrite a published tag (unchanged).
- A flaky or upstream failure (for example `runtime-image` hitting Debian mirror drift) blocks the release until re-run or fixed. This is intended.
- A tag pipeline uses the config of the tagged commit, so tags on older commits behave as before.
- The release gets slower by roughly the duration of the slowest check job.

### Testing

- Add a `test_*.sh` regression check (picked up by the `shell-tests` job) asserting that every job of the `test` workflow, except `coverage-final`, is also in the `release` workflow and required by `build-and-release`. This guards against the two lists drifting.
- Validate the config with `circleci config validate`.
- The end-to-end behaviour is only observable on the next real release tag: no throwaway `X.Y.Z` tag, since it would publish.

### Docs

- Update `docs/agents/architecture/install-and-release.md` and the header comments of `.circleci/config.yml`.

### Out of scope

- Checking that the tag equals `arcanum.version` before the zip and image are published (only `publish-cli` checks it today).
- No per-repo migration, no new root folder, no skill interaction changes.

## Benefits
A failing check publishes nothing, and the release script (#1039) can push a tag knowing CI gates the publish.
