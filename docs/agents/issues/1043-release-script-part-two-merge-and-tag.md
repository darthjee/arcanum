# Issue: Release script, part two: merge and tag

## Description
Part of #1039 (one-command release script), second half of the core flow. Depends on part one (the script up to a green PR). The structure and safety requirements in #1039 apply.

### Scope
In scope: confirmations, squash merge, CI on the merge commit, tagging and the runbook, in the same run that opened the PR.

Out of scope: resuming an open release PR (#1044) or a merged, untagged one (#1045); waiting for or checking the tag's `release` pipeline; deleting branches.

Until #1044 and #1045, a run that stops after the PR exists cannot be resumed: the preflight refuses to start again. Every failure message must therefore say how to finish by hand.

### Owner
`infra` (runbook may involve `architect`).

## Problem
After part one, `scripts/release.sh` stops at a green PR: the squash merge, the CI wait on `main` and the tag, which publishes, are still done by hand.

## Expected Behavior
### Confirmations
- Read one line from stdin. Only `y` or `yes` (any case) is yes. Anything else, an empty line or end of input is no. No `/dev/tty` or `FALLBACK=chat` protocol: this is a developer script, not a skill.
- The merge prompt shows the version, the PR URL and the head SHA. The tag prompt shows the tag, the merge commit and that pushing it publishes.
- A declined confirmation exits `1` and says how to continue by hand (or, before the merge, how to close the PR and start over).
- `--yes` skips both.

### Merge
- After the confirmation (the prompt may have waited a long time), query the PR again: still open, same head, `MERGEABLE`, green.
- Fetch and require `origin/main` to still be the commit the release branch was created from. If it moved, exit `5` without merging: the new commits were not part of the bump (for instance, a migration added to `next/` would not be rolled into the version). The message says to close the PR, delete the branch and run again.
- Run `gh pr merge --squash --match-head-commit <sha>`.
- Whatever that command's exit status, decide from the PR itself: it must be `MERGED`, with head equal to the pushed SHA and a merge commit SHA present (retried within the poll timeout). Otherwise exit `5`.
- The branch is not deleted.

### CI on main
- Read the merge commit's check rollup (check runs and commit statuses) in one GraphQL query, and classify it with `checks.sh`, with the same rules as for the PR, including two consecutive green polls. A truncated list (more pages) is never green.
- Same poll interval and timeout variables; this wait has its own full timeout.
- A failed query is retried. Red exits `3`; a timeout exits `5`.

### Tag
- Before tagging: fetch, require the merge commit to be an ancestor of `origin/main`, its `arcanum.version` to equal the version, and its first parent to be the commit the release branch was created from (covers `main` moving between the check and the merge).
- Create an annotated tag (`git tag -a -m <version>`) on the merge commit, never on `HEAD`.
- Check both the local and the remote tag before creating or pushing, comparing the peeled commit (`refs/tags/<tag>^{}`) for annotated tags. Same commit: skip that step. Another commit: exit `1`.
- Push with `git push --no-follow-tags origin refs/tags/<tag>`, never with force, then confirm with `git ls-remote` that the remote tag is on the merge commit.
- On success, print the tag, the commit and that CI's `release` workflow now publishes.

### Failures after the merge
Any failure or refusal between the merge and the tag push prints the reason, the PR URL, the merge commit and the commands to check CI and tag by hand. Nothing is reverted.

### Compatibility and migration
A run now goes on past the green PR, so a run with no input and no `--yes` ends with exit `1` at the merge confirmation instead of `0`. Update the usage text, the header comments and the final "done by hand" message. No per-repo migration: `scripts/` is not in the release zip.

## Solution
### What needs to be done
- `release/merge.sh`: confirm, then `gh pr merge --squash --match-head-commit <sha>` with the head that was seen green.
- `release/main_ci.sh`: wait for CI on the merge commit in `main`, with the same green rules as for the PR.
- `release/tags.sh`: confirm, then tag the PR's merge commit as read from GitHub. A tag already on that commit is skipped; one on another commit stops everything; tags are never moved. Push with `git push --no-follow-tags origin refs/tags/<tag>`.
- No input to a confirmation means "no". `--yes` skips confirmations, and the help says this includes the tag, which publishes.
- Tests with stubbed `gh` and git remote.
- Release runbook under `docs/agents/`, including the manual release.

### Testing
`scripts/test_release*.sh`, extending `release_test_fixture.sh` (`gh pr merge` squash-merges into the bare origin; stubbed GraphQL answers). Cases: each confirmation (yes, no, end of input, `--yes`), head changed, `main` moved, merge command failing with the PR open and with it merged, red / pending / timeout / failing query on `main`, tag already on the right commit (annotated and lightweight), tag on another commit, rejected tag push, and the full green run. Bash 3.2 compatible.

### Runbook
`docs/agents/release-runbook.md`, linked from `architecture/install-and-release.md` and `folder-structure.md` (whose `scripts/` row is updated too). It covers normal use, exit codes, how to finish or abandon each half state, and the full manual release (`scripts/bump-version.sh`, PR, squash merge, CI on `main`, tag and push).

### Security and performance
GitHub output stays untrusted data: SHAs are checked against a strict pattern and never evaluated. No new credentials; publishing stays in CI. Performance is not a concern.

### Alternatives considered
- Warning instead of stopping when `main` moved: rejected, the release could silently ship changes the bump never saw.
- REST check-runs plus statuses for the merge commit: rejected in favor of one GraphQL query, which has the same shape as the PR rollup.
- Pushing `<sha>:refs/tags/<tag>` without a local tag: rejected, the epic fixes the push form.

## Benefits
One command takes `main` to a pushed release tag, with a confirmation before each irreversible step.
