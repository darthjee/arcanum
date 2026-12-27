# Release runbook

How to release arcanum with `scripts/release.sh`, how to finish or abandon a release that stopped halfway, and how to release by hand. A release is a bare `X.Y.Z` tag on a commit of `main`. **Pushing that tag publishes**: CircleCI's `release` workflow builds and publishes the release (see [Install & Release Pipeline](architecture/install-and-release.md)).

## Normal use

```bash
scripts/release.sh --patch            # or --minor, --major, or an explicit X.Y.Z
scripts/release.sh --patch --dry-run  # local release branch only: no push, no PR
scripts/release.sh --help
```

From Claude Code, `/release patch|minor|major|X.Y.Z` (the repo-local skill in `.claude/skills/release/`) runs the script with `--yes`, so **it merges and publishes without asking**. It has no dry run; use the script for that.

It needs `git`, `gh` (authenticated), `jq` and the usual shell tools, including `tac` (GNU coreutils on macOS), a clean tree, and a current version already tagged with commits on top of it (except when resuming a [merged, untagged release](#merged-not-tagged)). In order, it:

1. creates `release/<version>` from `origin/main`, runs `scripts/bump-version.sh`, commits, pushes and returns to the starting branch;
2. opens the pull request and waits until it is mergeable and green;
3. **asks before the squash merge**, then checks the pull request and `origin/main` again and merges;
4. waits for CI on the merge commit in `main`;
5. **asks before the tag**, then creates an annotated tag on the merge commit and pushes it.

It does not wait for the `release` workflow the tag starts: watch it in CircleCI. No branch is deleted.

Green means the `test` check run passed and nothing else failed or is pending, on two polls in a row. Codacy checks are ignored. `RELEASE_POLL_INTERVAL` (default 30) and `RELEASE_POLL_TIMEOUT` (default 1800) are in seconds; each of the two CI waits gets the full timeout.

`--dry-run` leaves the local branch behind; delete it with `git branch -D release/<version>`.

### Confirmations

Each prompt reads one line from stdin. Only `y` or `yes` (any case) continues; anything else, an empty line or the end of input is no, and the script exits `1`. So a run with no input and no `--yes` stops at the merge prompt.

`--yes` skips **both** prompts, **including the one before the tag, so the release is published without any further question**.

### Exit codes

| Code | Meaning |
| --- | --- |
| `0` | The tag is pushed (or was already on the merge commit), or the dry run succeeded |
| `1` | General error, failed precondition, declined confirmation, or a refusal or failure while tagging |
| `2` | Bad arguments |
| `3` | CI failed, on the pull request or on `main` |
| `4` | The pull request has conflicts |
| `5` | Cannot merge (pull request closed or changed, `main` moved, merge not confirmed by GitHub) or a timeout |

## Interrupted releases

**With the release pull request open, run the script again with the same version** (`X.Y.Z`, or `--patch` / `--minor` / `--major`, which computes the same version while `main` has not moved). It resumes that pull request instead of bumping again. **With the release pull request merged but the version not tagged, run `scripts/release.sh V`** (the explicit version): it waits for CI on the merge commit, asks and tags it (see [Merged, not tagged](#merged-not-tagged)). A branch with no pull request is finished by hand or abandoned. The failure message prints the pull request, the merge commit (when there is one) and the commands.

In the commands below, `V` is the version.

### Branch created, no pull request

The bump, the push or `gh pr create` failed.

- **Finish:** push the branch if needed (`git push -u origin release/V`), open the pull request (`gh pr create --base main --head release/V --title "Bump version to V"`) and [run the script again](#pull-request-open). Do this only if the bump commit is complete.
- **Abandon:** `git switch main`, then `git branch -D release/V` and, if it was pushed, `git push origin --delete release/V`. A failed bump may leave changes in the tree; discard them first.

### Pull request open

CI failed, a wait timed out, a confirmation was declined or the terminal closed.

- **Resume:** run `scripts/release.sh V` again. It waits for green CI, asks before the merge, waits for CI on `main` and asks before the tag, as in a fresh run (`--yes` skips both prompts). The exit codes are the same, so a run stops with `3` while CI is still red. For a flaky check, rerun it, then run the script again.
- **Abandon:** `gh pr close <url>`, `git push origin --delete release/V` and `git branch -D release/V` (if the local branch exists), then run the script again.

The script resumes only when all of these hold:

- exactly one release pull request is open, and its version is the one asked for;
- it is open, targets `main` and comes from this repository (pull requests from forks are ignored), and its branch is exactly `release/V`;
- the branch holds exactly one commit on top of the current `origin/main`, with the subject `Bump version to V`, and `arcanum.version` on it is `V`;
- `--dry-run` is not given.

Otherwise it exits `1` without creating, pushing, merging or closing anything, and prints the pull request, the reason and how to go on. The usual preconditions (clean tree, current version tagged) still apply. The local release branch is neither needed nor touched.

So a CI fix is **not** pushed to the release branch: merge it into `main`, then close the pull request, delete the branch and start over. The same goes for any other move of `main`, since the new commits were not part of the bump (a migration added to `next/`, for instance, would not be rolled into the version).

To finish by hand instead: once CI is green, check that `main` has not moved since the branch was created (`git fetch origin && git rev-parse origin/release/V^ origin/main` prints the same commit twice). Then `gh pr merge <url> --squash --match-head-commit <head sha>` and continue with [Merged, not tagged](#merged-not-tagged).

If it is unclear whether the merge happened, check with `gh pr view <url> --json state,mergeCommit`.

### Merged, not tagged

`main` holds version `V` with no tag, and the script refuses new releases until it is tagged.

- **Finish:** run `scripts/release.sh V`. It waits for CI on the merge commit, asks before the tag and pushes it (`--yes` skips the question, **and so publishes**). The merge commit is what gets tagged, even when `main` has moved past it; the prompt then says how many commits `origin/main` is ahead.
- **By hand**, only when the script refuses or CI on the merge commit is red: wait for CI on the merge commit (`https://github.com/darthjee/arcanum/commit/<merge sha>`), then [tag it](#tag-and-push). A red CI has no automatic recovery. If the script reported that `main` moved during the merge, first review what the merge commit contains.
- **Abandon:** do not rewrite `main`. Fix the problem with a new pull request and tag `V` on a commit of `main` that holds `arcanum.version` `V`, or raise the version with a manual release.

The script resumes only when all of these hold:

- `V` is the version in `arcanum.version` on `origin/main` and origin has no tag `V`. Only that version is considered, however old the merge is;
- exactly one merged pull request comes from this repository's branch `release/V` (the branch may already be deleted), targets `main` and has a merge commit;
- the merge commit is on `origin/main`, `arcanum.version` on it is `V`, and its first parent is the first parent of the pull request's head (`refs/pull/<number>/head`). The commit subject is not checked;
- no higher version is tagged on origin, and no tag `V` exists elsewhere (tags are never moved);
- the version is given as `X.Y.Z`, and `--dry-run` is not given.

The merged release is handled before any open release pull request. The clean tree precondition still applies. The script refuses, without creating, pushing or tagging anything, when:

| Refusal | What to do |
| --- | --- |
| `--patch`, `--minor`, `--major` or another version was given | Run `scripts/release.sh V` |
| `--dry-run` was given | Run again without it |
| No merged release pull request matches ("Tag it first") | Tag by hand |
| More than one merged release pull request matches | Find the right merge commit, then tag by hand |
| A higher tag exists | Check before tagging `V`: it could move the "latest" release backwards |
| No merge commit yet | Try again in a moment |
| `main` moved during the merge (also a pull request with more than one commit, fixed by hand or updated from `main`) | Review the merge commit, then tag by hand |
| CI failed on the merge commit (exit `3`) | Handle it manually; for a flaky check, rerun it and run the script again |

### Tag created, not pushed

The push was rejected or interrupted. Run `scripts/release.sh V` again: it checks the local tag is on the merge commit, asks and pushes it. By hand: check `git rev-parse V^{commit}` prints the merge commit, then `git push --no-follow-tags origin refs/tags/V`. To abandon before the push, `git tag -d V`; the release is then [merged, not tagged](#merged-not-tagged).

A tag that exists on another commit stops the script. Never move or force-push a tag on origin: find out where it came from, and release a new version if it was already published.

### After the tag

A failing `release` workflow is handled in CircleCI, not by the script or a new tag: see [Failure and recovery](architecture/install-and-release.md#failure-and-recovery) and [Release gate](architecture/install-and-release.md#release-gate).

## Manual release

From a clean tree, with `V` the new version:

```bash
git fetch origin
git switch -c release/V --no-track origin/main
scripts/bump-version.sh V
git add -A
git commit -m "Bump version to V"
git push -u origin release/V
gh pr create --base main --head release/V --title "Bump version to V" --body "Release V."
gh pr checks <url> --watch
gh pr merge <url> --squash --match-head-commit "$(git rev-parse release/V)"
```

Then take the merge commit from `gh pr view <url> --json mergeCommit`, wait for CI on it in `main` (`https://github.com/darthjee/arcanum/commit/<merge sha>`), and tag it.

### Tag and push

Tag the merge commit by its SHA, never `HEAD`:

```bash
git fetch origin
git show <merge sha>:arcanum.version   # must print V
git tag -a -m V V <merge sha>
git push --no-follow-tags origin refs/tags/V
git ls-remote origin 'refs/tags/V^{}'  # must show <merge sha>
```
