# shellcheck shell=bash
# The release tag for scripts/release.sh: checks the merge commit, confirms and
# pushes an annotated tag, which publishes. A tag is never moved or
# force-pushed. Everything read from the remote is untrusted data and is never
# evaluated. Meant to be sourced, not run.
#
# Globals read:  VERSION (preflight.sh), BASE_SHA (branch.sh, resume.sh or
#                resume_merged.sh), MERGE_SHA (merge.sh or resume_merged.sh),
#                SHA_REGEX (args.sh)
# Globals set:   REMOTE_TAG_SHA
# Functions used from other files:
#   fail (args.sh), confirm (confirm.sh)

# The merge commit must be the release, on main, right on top of the branch
# point.
check_merge_commit() {
  local version parent
  git fetch --quiet --prune origin || fail 1 "could not fetch from origin; nothing was tagged."
  git merge-base --is-ancestor "$MERGE_SHA" origin/main \
    || fail 1 "the merge commit ${MERGE_SHA} is not on origin/main; nothing was tagged."
  version="$(git show "${MERGE_SHA}:arcanum.version")" \
    || fail 1 "could not read arcanum.version on the merge commit; nothing was tagged."
  [[ "$version" == "$VERSION" ]] \
    || fail 1 "arcanum.version on the merge commit is ${version}, not ${VERSION}; nothing was tagged."
  parent="$(git rev-parse "${MERGE_SHA}^1")" \
    || fail 1 "could not read the merge commit's parent; nothing was tagged."
  [[ "$parent" == "$BASE_SHA" ]] \
    || fail 1 "main moved during the merge: the merge commit's parent is ${parent}, not ${BASE_SHA}. The release needs a look before tagging; nothing was tagged."
}

# Sets REMOTE_TAG_SHA to the commit origin's tag points to (the peeled line for
# an annotated tag), or to nothing when origin has no such tag.
read_remote_tag() {
  local ref="refs/tags/${VERSION}" refs
  refs="$(git ls-remote origin "$ref" "${ref}^{}")" \
    || fail 1 "could not read the tag ${VERSION} on origin."
  REMOTE_TAG_SHA="$(awk -v ref="$ref" '
    $2 == ref { plain = $1 }
    $2 == ref "^{}" { peeled = $1 }
    END { print (peeled != "" ? peeled : plain) }' <<<"$refs")" \
    || fail 1 "could not read the tag ${VERSION} on origin."
  [[ -z "$REMOTE_TAG_SHA" || "$REMOTE_TAG_SHA" =~ $SHA_REGEX ]] \
    || fail 1 "origin's answer for the tag ${VERSION} is not a commit."
}

# Confirms, then tags MERGE_SHA and pushes the tag, skipping what is done.
tag_release() {
  local ref="refs/tags/${VERSION}" local_sha="" ahead
  check_merge_commit

  if git show-ref --verify --quiet "$ref"; then
    local_sha="$(git rev-parse --verify --quiet "${ref}^{commit}")" \
      || fail 1 "the local tag ${VERSION} does not point to a commit; tags are never moved."
    [[ "$local_sha" == "$MERGE_SHA" ]] \
      || fail 1 "the local tag ${VERSION} is on ${local_sha}, not on the merge commit; tags are never moved."
  fi
  read_remote_tag
  if [[ -n "$REMOTE_TAG_SHA" ]]; then
    [[ "$REMOTE_TAG_SHA" == "$MERGE_SHA" ]] \
      || fail 1 "the tag ${VERSION} on origin is on ${REMOTE_TAG_SHA}, not on the merge commit; tags are never moved."
    echo "The tag ${VERSION} is already on origin, on ${MERGE_SHA}; nothing to push."
    return 0
  fi

  ahead="$(git rev-list --count "${MERGE_SHA}..origin/main")" \
    || fail 1 "could not compare the merge commit with origin/main; nothing was tagged."
  echo "Ready to tag the release. Pushing the tag PUBLISHES it."
  echo "  Tag:          ${VERSION}"
  echo "  Merge commit: ${MERGE_SHA}"
  if [[ "$ahead" -gt 0 ]]; then
    echo "  origin/main is ${ahead} commit(s) ahead of the merge commit; the tag stays on the merge commit."
  fi
  confirm "Push the tag and publish?" || fail 1 "the tag was not confirmed; nothing was tagged."

  if [[ -z "$local_sha" ]]; then
    git tag -a -m "$VERSION" "$VERSION" "$MERGE_SHA" || fail 1 "could not create the tag ${VERSION}."
  fi
  git push --no-follow-tags origin "$ref" \
    || fail 1 "could not push the tag ${VERSION}. The local tag exists: only the push is left."
  read_remote_tag
  [[ "$REMOTE_TAG_SHA" == "$MERGE_SHA" ]] \
    || fail 1 "origin does not show the tag ${VERSION} on the merge commit; check it before doing anything else."

  echo "Pushed the tag ${VERSION} on ${MERGE_SHA}."
  echo "CircleCI's release workflow now publishes it."
}
