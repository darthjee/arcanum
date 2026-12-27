# shellcheck shell=bash
# Globals set here are read by the other parts.
# shellcheck disable=SC2034
# Resuming a release whose pull request was merged but never tagged, for
# scripts/release.sh: finds it, verifies it and sets what the CI wait and the
# tag read. It only reads, apart from fetching: nothing is created, pushed or
# merged. Only the current version on origin/main is considered. Everything read
# from GitHub is untrusted data and is never evaluated. Meant to be sourced, not
# run.
#
# Globals read:  REPO_SLUG (release.sh), SHA_REGEX, SEMVER_REGEX, BUMP_KIND,
#                DRY_RUN (args.sh), CURRENT_VERSION, VERSION, REMOTE_REFS
#                (preflight.sh)
# Globals set:   RESUMING_MERGED, RELEASE_BRANCH, BASE_SHA, HEAD_SHA, MERGE_SHA,
#                PR_URL, MANUAL_HINT
# Functions used from other files:
#   fail (args.sh), release_branch_name (summary.sh), remote_sha,
#   is_greater_version (preflight.sh), is_release_pr_url (resume.sh),
#   set_merged_hint (merge.sh), check_merge_commit (tags.sh)

# One line per pull request of this repository from <branch>: URL, base, head
# and merge commit, "-" for a missing one. An answer of another shape is an
# error.
# $branch is a jq variable, not a shell one.
# shellcheck disable=SC2016
MERGED_LIST_FILTER='
  def field: if . == null or . == "" then "-" else tostring | gsub("[\t\r\n]"; " ") end;
  if type != "array" then error("not a list") else .[] end
  | if (.isCrossRepository | type) != "boolean" or (.headRefName | type) != "string" then error("not a pull request") else . end
  | select(.isCrossRepository == false and .headRefName == $branch)
  | [.url, .baseRefName, .headRefOid, .mergeCommit.oid?] | map(field) | join("\t")'

# list_merged_prs <branch>: prints the lines of MERGED_LIST_FILTER.
list_merged_prs() {
  local json
  json="$(gh pr list -R "$REPO_SLUG" --state merged --head "$1" \
    --json headRefName,isCrossRepository,url,baseRefName,headRefOid,mergeCommit)" \
    || fail 1 "could not list the merged pull requests; try again."
  jq -r --arg branch "$1" "$MERGED_LIST_FILTER" <<<"$json" \
    || fail 1 "could not read the list of merged pull requests."
}

# refuse_merged <url> <reason> [hint]: exits 1 with the pull request, the reason
# and how to go on. A URL that is not this repository's is never printed.
refuse_merged() {
  MANUAL_HINT="${3:-To finish the release by hand, see docs/agents/release-runbook.md.}"
  PR_URL=""
  if is_release_pr_url "$1"; then
    PR_URL="$1"
  fi
  fail 1 "cannot resume the merged release pull request: $2"
}

# refuse_several_merged <lines of list_merged_prs>: exits 1 with every pull
# request of this repository.
refuse_several_merged() {
  local url rest urls=""
  while IFS=$'\t' read -r url rest; do
    if is_release_pr_url "$url"; then
      urls="${urls}  ${url}"$'\n'
    fi
  done <<<"$1"
  MANUAL_HINT="${urls}To finish the release by hand, see docs/agents/release-runbook.md."
  fail 1 "cannot resume: more than one merged release pull request matches ${CURRENT_VERSION}."
}

# Succeeds when origin has a semver tag higher than CURRENT_VERSION, and prints
# it.
higher_remote_tag() {
  local sha ref tag
  while read -r sha ref; do
    [[ "$ref" == refs/tags/* ]] || continue
    tag="${ref#refs/tags/}"
    [[ "$tag" =~ $SEMVER_REGEX ]] || continue
    if is_greater_version "$tag" "$CURRENT_VERSION"; then
      printf '%s\n' "$tag"
      return 0
    fi
  done <<<"$REMOTE_REFS"
  return 1
}

# read_release_base <url> <head>: sets BASE_SHA to the first parent of the pull
# request's head. Never taken from the merge commit, which would make the
# "main moved" check always pass.
read_release_base() {
  local url="$1" head="$2" number="${1##*/}"
  git fetch --quiet --no-tags origin "refs/pull/${number}/head" \
    || refuse_merged "$url" "could not fetch the pull request's head; try again."
  git cat-file -e "${head}^{commit}" 2>/dev/null \
    || refuse_merged "$url" "the head commit ${head} was not fetched."
  BASE_SHA="$(git rev-parse --verify --quiet "${head}^1")" \
    || refuse_merged "$url" "could not read the parent of ${head}."
}

# With origin's main version tagged, or no merged release pull request for it,
# sets RESUMING_MERGED to 0 and nothing else. With one that can be resumed, sets
# RESUMING_MERGED to 1, VERSION, RELEASE_BRANCH, BASE_SHA, HEAD_SHA, MERGE_SHA,
# PR_URL and MANUAL_HINT. Exits 1 otherwise.
resume_merged_release() {
  local branch prs url base head merge tag run_again
  RESUMING_MERGED=0
  [[ -z "$(remote_sha "refs/tags/${CURRENT_VERSION}")" ]] || return 0

  branch="$(release_branch_name "$CURRENT_VERSION")"
  # fail only leaves the subshell here, so its status has to be passed on.
  prs="$(list_merged_prs "$branch")" || exit $?
  [[ -n "$prs" ]] || return 0

  [[ "$prs" != *$'\n'* ]] || refuse_several_merged "$prs"
  IFS=$'\t' read -r url base head merge <<<"$prs"

  run_again="Run release.sh ${CURRENT_VERSION} to finish it."
  [[ -z "$BUMP_KIND" ]] \
    || refuse_merged "$url" "the release of ${CURRENT_VERSION} is merged but not tagged." "$run_again"
  [[ "$VERSION" == "$CURRENT_VERSION" ]] \
    || refuse_merged "$url" "the release of ${CURRENT_VERSION} is merged but not tagged, so ${VERSION} cannot be released yet." "$run_again"
  [[ "$DRY_RUN" -eq 0 ]] \
    || refuse_merged "$url" "--dry-run cannot resume. Run again without it."
  if tag="$(higher_remote_tag)"; then
    refuse_merged "$url" "the higher tag ${tag} is already on origin; tagging ${CURRENT_VERSION} could move the latest release backwards."
  fi
  [[ "$base" == "main" ]] || refuse_merged "$url" "it does not target main."
  is_release_pr_url "$url" \
    || refuse_merged "$url" "its URL is not a pull request of ${REPO_SLUG}."
  [[ "$head" =~ $SHA_REGEX ]] || refuse_merged "$url" "its head is not a commit."
  [[ "$merge" =~ $SHA_REGEX ]] \
    || refuse_merged "$url" "it has no merge commit yet." "Try again in a moment."
  read_release_base "$url" "$head"

  RESUMING_MERGED=1
  RELEASE_BRANCH="$branch"
  HEAD_SHA="$head"
  MERGE_SHA="$merge"
  PR_URL="$url"
  set_merged_hint
  MANUAL_HINT="${MANUAL_HINT}
If CI failed on the merge commit, there is no automatic recovery: it has to be handled manually."
  echo "Resuming the merged release of ${VERSION}: ${PR_URL}"
  echo "  Merge commit: ${MERGE_SHA}"
  check_merge_commit
}
