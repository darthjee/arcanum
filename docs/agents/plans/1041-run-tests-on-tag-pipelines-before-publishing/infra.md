# Infra Plan: Run tests on tag pipelines before publishing

Main plan: [plan.md](plan.md)

## Overview
Gate the publish jobs on the check jobs, guard the two job lists against drift, and document it. All changes belong to `infra`.

## Context
The `release` workflow publishes the zip, the runtime image and `arcanum-cli` without testing the tagged commit, because `test` ignores tags. `GH_TOKEN` and `DOCKERHUB_*` are CircleCI project env vars (no contexts, by the owner's choice), so every job receives them.

## Steps

- [01 — Gate the release workflow](infra/01-gate-release-workflow.md)
- [02 — Add the drift check](infra/02-add-drift-check.md)
- [03 — Update the docs](infra/03-update-docs.md)

## CI Checks
- repo root: `make shell-test` (CI job: `shell-tests`)
- repo root: `circleci config validate .circleci/config.yml`

## Notes
- The end-to-end behaviour is only observable on the next real release tag. Do not push a throwaway `X.Y.Z` tag: it would publish.
- Unsetting the variables prevents accidental use, it is not a security boundary.
