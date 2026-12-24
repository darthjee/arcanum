# infra Plan: Add JSCPD duplication checking to shared/

Main plan: [plan.md](plan.md)

## Shared contracts

Rely on `shared/.jscpd.json` and `yarn duplication` in `shared/`, delivered by `shared`. Provide `make shared-duplication` and the `yarn duplication || true` step.

## Implementation Steps

### Step 1 — Makefile and CircleCI
Add a `shared-duplication` target next to the other `shared-*` targets (`$(CORE_COMPOSE) run --rm $(SHARED_SERVICE) sh -c "$(YARN_INSTALL) && yarn duplication"`), list it in `.PHONY`, and leave `shared-check` unchanged. In `.circleci/config.yml`, add a "Duplication report (non-blocking)" step running `yarn duplication || true` to the `shared` job, after Lint, as in core's job. Do not add it to `shared-node-floor`.

### Step 2 — Keep the config out of releases
Add `shared/.jscpd.json` to `EXCLUDES` in `scripts/build_release_zip.sh` and to the root `.dockerignore`, and add it to the excluded-paths list in `core/spec/release/buildReleaseZipList_spec.js`.

## Files to Change
- `Makefile` — `shared-duplication` target.
- `.circleci/config.yml` — duplication step in the `shared` job.
- `scripts/build_release_zip.sh` — `EXCLUDES` entry.
- `.dockerignore` — matching entry.
- `core/spec/release/buildReleaseZipList_spec.js` — expect the file to be excluded.

## CI Checks
- `core`: `make core-test` (CI job: `test`)
- `shared`: `make shared-duplication` (CI job: `shared`)
