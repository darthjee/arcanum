# Gate the release workflow

In `.circleci/config.yml`:

1. Add a reusable command (under `commands:`), `drop-publish-credentials`, with one `run` step that appends `unset GH_TOKEN DOCKERHUB_USERNAME DOCKERHUB_TOKEN` to `$BASH_ENV`.
2. Call it in each check job (`test`, `checks`, `mod-checks`, `cli`, `cli-node-floor`, `shared`, `shared-node-floor`, `shell-tests`, `runtime-image`), right after `checkout` and before any step that runs repository or third-party code. It goes after `checkout`, not before, so nothing touches `~/project` ahead of the clone. Publish jobs do not call it.
3. In the `release` workflow, list those nine jobs with a filter block shared through a YAML anchor: `branches: ignore: /.*/`, `tags: only: /^\d+\.\d+\.\d+$/`. Reuse the same anchor on the three publish jobs.
4. Give `build-and-release` a `requires:` with all nine. `publish-image` and `publish-cli` keep `requires: [build-and-release]`.
5. Leave the `test` workflow's job list and filters as they are. `coverage-final` is not added to `release`.
6. In the `test` and `shared` jobs, run the Codacy partial upload only when `CIRCLE_TAG` is empty (`if [ -z "${CIRCLE_TAG:-}" ]; then ... fi`), keeping it non-blocking.
7. Update the header comments: the release gate, the credential handling, and the `shell-tests` comment's claim that no publish credentials reach the tests.

## Files to Change
- `.circleci/config.yml` — command, check jobs, `release` workflow, Codacy steps, comments.
