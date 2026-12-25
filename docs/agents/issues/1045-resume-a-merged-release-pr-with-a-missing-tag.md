# Issue: Resume a merged release PR with a missing tag

## Description
Part of #1039 (one-command release script). Depends on resuming an open release PR (#1044). Owner: `infra`.

## Problem
A release PR that was merged but not tagged is a half state: the version is already bumped, and the release script refuses to continue ("previous release is unfinished. Tag it first").

## Expected Behavior
- `release.sh V`, where `V` equals the version on `origin/main` and has no tag, resumes the release: it waits for CI on the merge commit, asks for confirmation and tags it.
- `--patch`, `--minor` and `--major` refuse in this state and tell the user to run `release.sh V`.
- Only the current version on `origin/main` is considered, with no time window.
- The merge commit is tagged even when `main` has moved past it; the confirmation prompt says how far ahead `main` is.
- An open release PR existing at the same time does not take priority: the merged, untagged release is handled first.
- It refuses when:
  - more than one merged release PR matches;
  - a tag higher than `V` already exists (tagging `V` could move the "latest" release backwards);
  - `--dry-run` is given, as in the open-PR resume;
  - no merged release PR matches (keeps the current "tag it first" refusal);
  - CI failed on the merge commit (no automatic recovery; the message says it must be handled manually);
  - `main` moved during the merge (tagging stays manual).

## Solution
- Add `release/resume_merged.sh` under `scripts/`, running before the release preconditions, which currently reject this state.
- Guards: PR from this repository only, base `main`, branch exactly `release/V`, merge commit on `main`, matching version and parent, tags never moved. The commit subject is not checked, since GitHub appends `(#N)` on squash.
- For the "`main` moved during merge" guard, recover the release base from the PR head parent (`refs/pull/N/head`), not from the merge commit, which would make the check always pass.
- Reuse the existing CI wait and tagging steps.
- Update the hints and usage text that say a merged release cannot be resumed.
- Tests with stubbed `gh` and git remote (the release test fixture needs a merged PR list and pull refs).
- Update the runbook (`docs/agents/release-runbook.md`).
