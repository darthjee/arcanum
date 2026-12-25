# Issue: Resume an open release PR

## Description
Part of #1039 (one-command release script). Depends on the merge and tag part (#1043). The structure and safety requirements in #1039 apply.

### Scope
In scope: continuing a release whose pull request is already open, from waiting for CI on.

Out of scope: a release branch with no pull request (local or pushed), which keeps today's refusal and the runbook's manual steps; a merged, untagged release (#1045).

### Owner
`infra`.

## Problem
When CI fails or the terminal closes after the PR is opened, `scripts/release.sh` cannot continue: the preflight refuses to start while a release PR is open or the release branch exists, so the release has to be finished by hand.

## Expected Behavior
Running the script again with the same version argument (`X.Y.Z`, or `--patch` / `--minor` / `--major`, which computes the same version while `main` has not moved) resumes the open release PR instead of bumping again.

### What is resumed
All of these must hold:

- the PR is open, targets `main` and comes from this repository (forks can name a branch `release/...`);
- its branch name passes the strict parser (`parse_release_branch`) and its version equals the requested one;
- the branch holds exactly one commit on top of the current `origin/main`, with the subject `Bump version to <version>`, and `arcanum.version` on it equals the version.

The last rule means extra commits (for instance a CI fix pushed by hand) and a `main` that moved both stop the run. A CI fix goes to `main`, and the release starts over.

### When it cannot be resumed
The script exits non-zero without creating, pushing, merging or closing anything, prints the PR URL, the reason and how to finish or abandon by hand. This includes an open release PR for another version, more than one open release PR, and `--dry-run` while a release PR is open.

### After resuming
The script says it is resuming, with the PR URL and head SHA, then follows the normal flow: wait for green CI, confirm, squash merge, CI on `main`, confirm, tag. `--yes` skips both confirmations, as in a fresh run. The existing exit codes apply (for instance `3` when CI is still red, so rerunning a flaky job and running the script again continues the release).

A resumed run does not depend on the local release branch existing, and leaves it alone.

## Solution
- `scripts/release/resume.sh`: find the open release PR for the version, verify it and set the values the later steps read (`RELEASE_BRANCH`, `BASE_SHA`, `HEAD_SHA`, `PR_URL`).
- `scripts/release.sh` / `preflight.sh`: take the resume path before the checks that refuse an open release PR or an existing release branch; the other preconditions still apply.
- Update the usage text, header comments and the "cannot resume" messages for the open PR case.
- Tests with stubbed `gh` and git remote, in `scripts/test_release*.sh`: successful resume (also without the local branch), fork PR ignored, other version, several release PRs, non-strict branch name, extra commit, `main` moved, wrong subject or `arcanum.version`, `--dry-run`, red CI. Bash 3.2 compatible.
- Update `docs/agents/release-runbook.md` (interrupted releases).

## Benefits
A failed or interrupted release continues with the same command, without bumping twice.
