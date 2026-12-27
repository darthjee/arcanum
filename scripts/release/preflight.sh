# shellcheck shell=bash
# Globals set here are read by the other parts.
# shellcheck disable=SC2034
# Everything scripts/release.sh checks before it creates anything: the tree,
# the tools, the version to release and the release preconditions.
# Meant to be sourced, not run.
#
# Globals read:  REPO_SLUG (release.sh), SEMVER_REGEX, BUMP_KIND, VERSION_ARG
#                (args.sh)
# Globals set:   CURRENT_VERSION, VERSION, REMOTE_REFS
# Functions used from other files:
#   fail (args.sh), release_branch_name (summary.sh)

# Keep the bump's tools in step with scripts/bump-version/checks.sh.
REQUIRED_TOOLS="git gh jq find grep sed awk tac mktemp"

run_preflight() {
  check_required_tools
  check_clean_tree
  gh auth status >/dev/null 2>&1 || fail 1 "gh is not authenticated; run 'gh auth login'."
  git fetch --quiet --prune origin || fail 1 "could not fetch from origin; check the remote and try again."
}

check_required_tools() {
  local tool missing=""
  for tool in $REQUIRED_TOOLS; do
    command -v "$tool" >/dev/null 2>&1 || missing="${missing} ${tool}"
  done
  [[ -z "$missing" ]] \
    || fail 1 "required tool(s) not found:${missing}. Install them first (tac comes with GNU coreutils)."
}

check_clean_tree() {
  local changes
  changes="$(git status --porcelain --untracked-files=all)" || fail 1 "could not read the tree's status."
  [[ -z "$changes" ]] \
    || fail 1 "the tree is not clean; commit or remove these first:"$'\n'"${changes}"
}

# Sets CURRENT_VERSION from origin/main (never the working tree) and VERSION.
resolve_version() {
  CURRENT_VERSION="$(git show origin/main:arcanum.version)" \
    || fail 1 "could not read arcanum.version on origin/main."
  [[ "$CURRENT_VERSION" =~ $SEMVER_REGEX ]] \
    || fail 1 "arcanum.version on origin/main is not valid semver: ${CURRENT_VERSION}"

  local major="${BASH_REMATCH[1]}" minor="${BASH_REMATCH[2]}" patch="${BASH_REMATCH[3]}"
  case "$BUMP_KIND" in
    patch) VERSION="${major}.${minor}.$((patch + 1))" ;;
    minor) VERSION="${major}.$((minor + 1)).0" ;;
    major) VERSION="$((major + 1)).0.0" ;;
    *) VERSION="$VERSION_ARG" ;;
  esac
}

# Sets REMOTE_REFS, which the preconditions and both resumes read.
load_remote_refs() {
  REMOTE_REFS="$(git ls-remote origin)" || fail 1 "could not list origin's refs; try again."
}

# What holds for a fresh release and for a resumed open one. Needs
# load_remote_refs first. A fresh one also needs check_no_release_branch; open
# release pull requests are resume.sh's, merged ones resume_merged.sh's.
check_release_preconditions() {
  check_current_version_released
  check_target_version
}

# Prints the SHA of <ref> on origin, or nothing when it is not there.
remote_sha() {
  awk -v ref="$1" '$2 == ref { print $1 }' <<<"$REMOTE_REFS"
}

# origin/main's version must be tagged, with commits on top of the tag.
check_current_version_released() {
  local ref="refs/tags/${CURRENT_VERSION}" sha count
  sha="$(remote_sha "$ref")"
  [[ -n "$sha" ]] \
    || fail 1 "version ${CURRENT_VERSION} has no tag on origin: the previous release is unfinished. Tag it first."

  # The fetch skips a tag that is not on a fetched branch.
  if ! git cat-file -e "$sha" 2>/dev/null; then
    git fetch --quiet --no-tags origin "$ref" || fail 1 "could not fetch the tag ${CURRENT_VERSION}."
  fi
  count="$(git rev-list --count "${sha}..origin/main")" \
    || fail 1 "could not compare the tag ${CURRENT_VERSION} with origin/main."
  [[ "$count" -gt 0 ]] \
    || fail 1 "nothing to release: origin/main has no commits since the tag ${CURRENT_VERSION}."
}

# Succeeds when semver <a> is greater than semver <b>, comparing numerically.
is_greater_version() {
  local a b i
  IFS=. read -r -a a <<<"$1"
  IFS=. read -r -a b <<<"$2"
  for i in 0 1 2; do
    ((a[i] > b[i])) && return 0
    ((a[i] < b[i])) && return 1
  done
  return 1
}

check_target_version() {
  is_greater_version "$VERSION" "$CURRENT_VERSION" \
    || fail 1 "version ${VERSION} is not greater than the current ${CURRENT_VERSION}; pick a higher one."
  [[ -z "$(remote_sha "refs/tags/${VERSION}")" ]] \
    || fail 1 "the tag ${VERSION} already exists on origin; pick another version."
}

check_no_release_branch() {
  local branch
  branch="$(release_branch_name "$VERSION")"
  ! git show-ref --verify --quiet "refs/heads/${branch}" \
    || fail 1 "the local branch ${branch} already exists; delete it (git branch -D ${branch}) if it is not needed."
  [[ -z "$(remote_sha "refs/heads/${branch}")" ]] \
    || fail 1 "the branch ${branch} already exists on origin; delete it there if it is not needed."
}
