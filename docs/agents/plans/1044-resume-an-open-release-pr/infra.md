# Infra Plan: Resume an open release PR

Main plan: [plan.md](plan.md)

## Overview
Add `scripts/release/resume.sh`, take that path from `main()` when an open release PR exists, then cover it with tests and docs.

## Context
`check_release_preconditions` (`scripts/release/preflight.sh`) refuses when a release PR is open or the release branch exists. The later steps (`wait_for_green`, `merge_release_pr`, `wait_for_main_ci`, `tag_release`) only need `VERSION`, `RELEASE_BRANCH`, `BASE_SHA`, `HEAD_SHA` and `PR_URL`, so resuming means verifying the PR and setting those.

## Steps

- [01 — Add the resume part](infra/01-resume-part.md)
- [02 — Wire it into the release flow](infra/02-wire-flow.md)
- [03 — Tests](infra/03-tests.md)
- [04 — Docs](infra/04-docs.md)

## CI Checks
- `scripts/`: `make shell-test` (CI job: `shell-tests`)

## Notes
- Bash 3.2 compatible. Keep one concern per file (#1039) and the part header comment (globals read and set, functions used).
- GitHub output is untrusted: never evaluate it; SHAs match `SHA_REGEX`, branch names go only through `parse_release_branch`.
- Out of scope: a branch with no PR, and a merged, untagged release (#1045).
