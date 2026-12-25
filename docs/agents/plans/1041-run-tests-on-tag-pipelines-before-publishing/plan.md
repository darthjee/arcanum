# Plan: Run tests on tag pipelines before publishing

Issue: [1041-run-tests-on-tag-pipelines-before-publishing.md](../../issues/1041-run-tests-on-tag-pipelines-before-publishing.md)

## Overview
The `release` workflow runs every check job of the `test` workflow on `X.Y.Z` tags and publishes only if all of them pass. The `test` workflow is unchanged in shape and name.

See [infra.md](infra.md) for the full plan.
