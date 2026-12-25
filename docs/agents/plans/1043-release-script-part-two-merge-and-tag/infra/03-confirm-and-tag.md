# Confirm and tag

New `release/tags.sh`, `tag_release`:

1. `git fetch --quiet --prune origin`. Require: `MERGE_SHA` is an ancestor of `origin/main`; `git show MERGE_SHA:arcanum.version` equals `VERSION`; `MERGE_SHA^1` equals `BASE_SHA`. Otherwise exit `1`; for a parent mismatch, say that `main` moved during the merge and the release needs a look before tagging.
2. Read the local tag (`refs/tags/<v>^{commit}`) and the remote one (`git ls-remote origin refs/tags/<v> 'refs/tags/<v>^{}'`, preferring the peeled line). Either on another commit: exit `1`. A failed `ls-remote` exits `1`, never reads as "no tag".
3. Remote tag already on `MERGE_SHA`: report it and skip the rest.
4. `confirm`, showing tag, merge commit and that pushing publishes. Declined: exit `1`.
5. Create the annotated tag if there is no local one, then `git push --no-follow-tags origin refs/tags/<v>` (no force).
6. Verify with `ls-remote` that the remote tag is on `MERGE_SHA`.
7. Print tag, commit and that the CircleCI `release` workflow now publishes.

In `release.sh`, source `confirm.sh`, `merge.sh`, `main_ci.sh`, `tags.sh`; call `merge_release_pr`, `wait_for_main_ci`, `tag_release` after `wait_for_green`; drop the "done by hand" message and update the header comment. `main()` must still read as the whole release.

## Files to Change
- `scripts/release/tags.sh` — new.
- `scripts/release.sh` — wiring and header.
