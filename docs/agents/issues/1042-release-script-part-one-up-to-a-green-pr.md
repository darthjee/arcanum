# Issue: Release script, part one: up to a green PR

## Description
Part of #1039 (one-command release script), first half of the core flow. Depends on #1040 (version bump safe for automation), which is done. The structure and safety requirements in #1039 apply.

### Scope
In scope: everything up to a green PR. The script then prints the PR URL and says that the merge and tag are done by hand.

Out of scope: confirmations, merge, CI on `main`, tagging and the release runbook (#1043); resuming an open or merged release PR (#1044, #1045).

### Owner
`infra`.

## Problem
Releasing arcanum is manual: run the bump, commit, open a PR and watch CI by hand. A mistake in this path is costly, so the automation needs strict preconditions and positive evidence of a green CI.

## Expected Behavior
### Arguments
- Exactly one of `X.Y.Z` (strict semver, no `v`, no leading zeros), `--patch`, `--minor` or `--major`.
- No version argument (with or without other flags): print the usage and exit `2`. Two version arguments or an unknown flag: exit `2`.
- `--help`: usage, exit `0`. It describes what the script does today (stops at a green PR).
- `--yes`: accepted and documented, with no effect until #1043 adds the confirmations. Pushing and opening the PR need no confirmation.
- `--patch` / `--minor` / `--major` are computed from `arcanum.version` on `origin/main`, never from the working tree.
- All argument validation happens before any fetch or change.

### Preconditions
Checked before the branch is created; each one stops with exit `1` and a message saying what to do:

- The tree is clean, untracked files included.
- Required tools exist: `git`, `gh` (authenticated), `jq`, and the tools the bump needs (including `tac`, missing on stock macOS).
- `origin/main`'s current version has a tag on the remote (`git ls-remote`). If not, a previous release is unfinished and must be tagged first.
- There is at least one commit on `origin/main` since that tag. Otherwise there is nothing to release.
- The target version is strictly greater than the current one.
- The target tag does not exist on the remote.
- `release/<version>` exists neither locally nor on `origin`.
- No release PR from this repository is open, for any version (detected with the strict parser in `summary.sh`; fork PRs are ignored). The message includes its URL. Resuming it is #1044.

### Working tree
- After a successful push, return to the starting branch (or detached commit) before opening and polling the PR, so the checkout is not held while waiting.
- After `--dry-run`, also return to the starting ref. The local release branch is kept for inspection; print how to view and delete it.
- A failure before the push leaves the tree as it is, and prints the current branch and the reason. No automatic recovery.

### Green CI
`pr.sh` reads the PR in one query (head SHA, state, mergeable, check rollup) and passes plain lines (kind, name, status, conclusion or state) to `checks.sh`.

- The required check is the **check run** named `test`. Verified on merged PRs: it is CircleCI's workflow-level check for the whole `test` workflow. It is not the commit status `ci/circleci: test`, which covers only one job.
- Names starting with `Codacy` are ignored entirely, whether failing or pending.
- **Red**: any other check or status with a failing or unknown conclusion or state (`FAILURE`, `ERROR`, `CANCELLED`, `TIMED_OUT`, `ACTION_REQUIRED`, `STARTUP_FAILURE`, `STALE`), or a `test` check that completed with anything but `SUCCESS`.
- **Pending**: nothing red, and something is unfinished, the `test` check is absent, or there are no checks at all.
- **Green**: the `test` check is `SUCCESS` and every other check and status is finished with `SUCCESS`, `NEUTRAL` or `SKIPPED`.
- `pr.sh` accepts green only when the PR is `MERGEABLE`, its head is the pushed SHA, and two consecutive polls are green (guards against a check that registers late).

### Polling
- Every 30 s, for at most 30 min. Both can be overridden by environment variables (`RELEASE_POLL_INTERVAL`, `RELEASE_POLL_TIMEOUT`), mainly for tests.
- A failed `gh` query is retried within the same timeout and is never green.
- `mergeable = UNKNOWN` keeps polling.
- Stop early on: a red check (exit `3`), a conflict (exit `4`), a PR closed or merged by someone else, or a changed head (exit `5`).

Every failure after the PR exists prints the reason and the PR URL.

### Exit codes
`0` green PR or successful dry run, `1` general, `2` arguments, `3` CI failed, `4` conflicts, `5` cannot merge or timed out.

## Solution
### What needs to be done
`scripts/release.sh [X.Y.Z | --patch | --minor | --major] [--yes] [--dry-run] [--help]`, ending at a green PR.

- Entry point `scripts/release.sh`: sources the parts and runs `main`, ending with `{ main "$@"; exit; }` on one line.
- `release/args.sh`: usage, flags, validation.
- `release/preflight.sh`: clean tree (untracked files count), required tools, `git fetch --prune origin`, release preconditions.
- `release/summary.sh`: builds and strictly parses the `release/<version>` branch name.
- `release/branch.sh`: branch from `origin/main`, run the bump, commit, push.
- `release/pr.sh`: open the PR with `gh` and poll it.
- `release/checks.sh`: pure classification of check lines as red, pending or green, with no `gh` call.

### Branch, commit and PR
- Create `release/<version>` from `origin/main` without upstream tracking. Source every part before the first checkout.
- The bump that runs is the one on `origin/main` (the checked out branch), always with an explicit `X.Y.Z`.
- Stop with "nothing to release" if the bump leaves no changes. Otherwise `git add -A` (the tree was clean, so every change is from the bump).
- Commit message and PR title: `Bump version to <version>` (existing convention). PR base `main`, repository `darthjee/arcanum`, short body saying it was opened by `scripts/release.sh`.
- Never force-push and never delete a branch.

### Testing
- `scripts/test_release*.sh`, picked up by the `shell-tests` job, with a stubbed `gh` on `PATH`, a local bare repository as `origin` and a stubbed bump script.
- `checks.sh` is tested directly with line fixtures (red, pending, green, no checks, Codacy failing, `test` skipped, unknown state).
- End-to-end cases: usage and exit codes, each precondition leaving the repository unchanged, dry run (no push, no PR), green, red, conflict, timeout, failing `gh` query.
- The scripts must work on bash 3.2 (macOS).

### Other
- Branch names read from GitHub are untrusted: match the strict pattern, never `eval` them.
- Docs: header comments in each part, and the `scripts/` row in `docs/agents/folder-structure.md`.
- No per-repo migration: `scripts/` is not in the release zip.

## Benefits
One command takes `main` to a green release PR, with no risk of releasing by default or reading a missing check as success.
