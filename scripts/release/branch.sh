# shellcheck shell=bash
# Globals set here are read by the other parts.
# shellcheck disable=SC2034
# The release branch for scripts/release.sh: branch from origin/main, bump,
# commit, push and return to the starting ref. Never force-pushes and never
# deletes a branch. Meant to be sourced, not run.
#
# Globals read:  REPO_ROOT (release.sh), VERSION (preflight.sh), DRY_RUN,
#                SHA_REGEX (args.sh)
# Globals set:   START_BRANCH, START_SHA, RELEASE_BRANCH, BASE_SHA, HEAD_SHA
# Functions used from other files:
#   fail (args.sh), release_branch_name (summary.sh)

# A failure before the push: the tree stays as it is.
fail_in_place() {
  local current
  current="$(git symbolic-ref --quiet HEAD)" || current="a detached HEAD"
  fail 1 "$1 Nothing was undone; the current branch is ${current#refs/heads/}."
}

# Records the branch, or the commit when detached, to come back to.
record_start_ref() {
  local ref
  START_BRANCH=""
  if ref="$(git symbolic-ref --quiet HEAD)"; then
    START_BRANCH="${ref#refs/heads/}"
  fi
  START_SHA="$(git rev-parse HEAD)" || fail 1 "could not read the current commit."
}

return_to_start_ref() {
  if [[ -n "$START_BRANCH" ]]; then
    git switch --quiet "$START_BRANCH" || fail_in_place "could not switch back to ${START_BRANCH}."
  else
    git switch --quiet --detach "$START_SHA" || fail_in_place "could not switch back to ${START_SHA}."
  fi
}

# Runs the checked out bump script and commits everything it changed.
commit_bump() {
  local changes
  "${REPO_ROOT}/scripts/bump-version.sh" "$VERSION" || fail_in_place "the version bump failed."
  changes="$(git status --porcelain --untracked-files=all)" \
    || fail_in_place "could not read the tree's status."
  [[ -n "$changes" ]] || fail_in_place "nothing to release: the bump changed nothing."

  # The tree was clean, so every change is from the bump.
  git add -A || fail_in_place "could not stage the bump."
  git commit --quiet -m "Bump version to ${VERSION}" || fail_in_place "could not commit the bump."
  HEAD_SHA="$(git rev-parse HEAD)" || fail_in_place "could not read the bump commit."
}

create_release_branch() {
  record_start_ref
  RELEASE_BRANCH="$(release_branch_name "$VERSION")"
  BASE_SHA="$(git rev-parse origin/main)" || fail 1 "could not read origin/main."
  [[ "$BASE_SHA" =~ $SHA_REGEX ]] || fail 1 "origin/main is not a commit: ${BASE_SHA}"
  git switch --quiet -c "$RELEASE_BRANCH" --no-track "$BASE_SHA" \
    || fail_in_place "could not create ${RELEASE_BRANCH}."
  commit_bump

  if [[ "$DRY_RUN" -eq 0 ]]; then
    git push -u origin "$RELEASE_BRANCH" || fail_in_place "could not push ${RELEASE_BRANCH}."
  fi
  return_to_start_ref

  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "Dry run: ${RELEASE_BRANCH} holds the bump commit ${HEAD_SHA}; nothing was pushed."
    echo "View it with:   git show ${RELEASE_BRANCH}"
    echo "Delete it with: git branch -D ${RELEASE_BRANCH}"
  fi
}
