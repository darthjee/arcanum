# Add the drift check

Add `scripts/test_circleci_release_gate.sh`, following the existing `test_*.sh` convention (plain bash with a `fail()` helper, bash 3.2 compatible, no `yq` or other new dependency). `scripts/run_shell_tests.sh` discovers it.

It reads `.circleci/config.yml` and asserts:

- every job in the `test` workflow, except `coverage-final`, is listed in the `release` workflow;
- each of them is in `build-and-release`'s `requires`;
- each of them calls `drop-publish-credentials`;
- `publish-image` and `publish-cli` require `build-and-release`.

It fails if it parses an empty job list, so a layout change cannot make it pass vacuously. Check once that it fails when a job is removed from the `requires` list.

## Files to Change
- `scripts/test_circleci_release_gate.sh` — new regression check.
