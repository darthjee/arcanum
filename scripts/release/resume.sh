# shellcheck shell=bash
# Globals set here are read by the other parts.
# shellcheck disable=SC2034
# Resuming an open release pull request for scripts/release.sh: finds it,
# verifies it and sets what the later steps read. It only reads: nothing is
# created, pushed, merged or closed, and the local release branch is never
# looked at. Everything read from GitHub is untrusted data and is never
# evaluated. Meant to be sourced, not run.
#
# Globals read:  REPO_SLUG (release.sh), SHA_REGEX, DRY_RUN (args.sh), VERSION,
#                REMOTE_REFS (preflight.sh)
# Globals set:   RESUMING, RELEASE_BRANCH, BASE_SHA, HEAD_SHA, PR_URL,
#                MANUAL_HINT
# Functions used from other files:
#   fail (args.sh), release_branch_name, parse_release_branch (summary.sh),
#   remote_sha (preflight.sh), abandon_hint (merge.sh)

# One line per pull request of this repository: branch, URL, base and head, "-"
# for a missing one. An answer of another shape is an error.
RESUME_LIST_FILTER='
  def field: if . == null or . == "" then "-" else tostring | gsub("[\t\r\n]"; " ") end;
  if type != "array" then error("not a list") else .[] end
  | if (.isCrossRepository | type) != "boolean" or (.headRefName | type) != "string" then error("not a pull request") else . end
  | select(.isCrossRepository == false)
  | [.headRefName, .url, .baseRefName, .headRefOid] | map(field) | join("\t")'

# Prints the lines of RESUME_LIST_FILTER whose branch is a release branch.
list_release_prs() {
  local json lines line
  json="$(gh pr list -R "$REPO_SLUG" --state open --limit 1000 \
    --json headRefName,isCrossRepository,url,baseRefName,headRefOid)" \
    || fail 1 "could not list the open pull requests; try again."
  lines="$(jq -r "$RESUME_LIST_FILTER" <<<"$json")" \
    || fail 1 "could not read the list of open pull requests."

  while IFS= read -r line; do
    if parse_release_branch "${line%%$'\t'*}" >/dev/null; then
      printf '%s\n' "$line"
    fi
  done <<<"$lines"
}

# Succeeds when <url> is a pull request of this repository.
is_release_pr_url() {
  local regex="^https://github\\.com/${REPO_SLUG}/pull/[1-9][0-9]*\$"
  [[ "$1" =~ $regex ]]
}

# pr_hint <url> <branch>: how to finish or abandon that pull request by hand. A
# URL that is not this repository's is never put into a command.
pr_hint() {
  local PR_URL="$1" RELEASE_BRANCH="$2"
  if ! is_release_pr_url "$PR_URL"; then
    echo "Look at the open pull request of ${RELEASE_BRANCH} on GitHub."
    return 0
  fi
  echo "To finish ${PR_URL} by hand, see docs/agents/release-runbook.md."
  abandon_hint
}

# refuse_resume <url> <branch> <reason>: exits 1 with the pull request, the
# reason and how to go on by hand.
refuse_resume() {
  MANUAL_HINT="$(pr_hint "$1" "$2")"
  PR_URL=""
  if is_release_pr_url "$1"; then
    PR_URL="$1"
  fi
  fail 1 "cannot resume the open release pull request: $3"
}

# refuse_several <lines of list_release_prs>: exits 1 with every pull request.
refuse_several() {
  local branch url rest hints=""
  while IFS=$'\t' read -r branch url rest; do
    hints="${hints}$(pr_hint "$url" "$branch")"$'\n'
  done <<<"$1"
  MANUAL_HINT="${hints%$'\n'}"
  fail 1 "cannot resume: more than one release pull request is open. Keep only one."
}

# check_release_commit <url> <branch> <head> <main sha>: the branch has to be
# the single bump commit for VERSION, right on top of origin/main.
check_release_commit() {
  local url="$1" branch="$2" head="$3" main_sha="$4" parents subject version

  [[ "$(remote_sha "refs/heads/${branch}")" == "$head" ]] \
    || refuse_resume "$url" "$branch" "origin's ${branch} is not at the pull request's head ${head}."
  git cat-file -e "${head}^{commit}" 2>/dev/null \
    || refuse_resume "$url" "$branch" "the head commit ${head} was not fetched; try again."
  parents="$(git rev-list --parents -n 1 "$head")" \
    || refuse_resume "$url" "$branch" "could not read the parents of ${head}."
  [[ "$parents" == "${head} ${main_sha}" ]] \
    || refuse_resume "$url" "$branch" "${branch} is not exactly one commit on top of origin/main (${main_sha}): it has extra commits, or main moved. A CI fix goes to main, and the release starts over."
  subject="$(git log -1 --format=%s "$head")" \
    || refuse_resume "$url" "$branch" "could not read the subject of ${head}."
  [[ "$subject" == "Bump version to ${VERSION}" ]] \
    || refuse_resume "$url" "$branch" "the subject of ${head} is not 'Bump version to ${VERSION}'."
  version="$(git show "${head}:arcanum.version")" \
    || refuse_resume "$url" "$branch" "could not read arcanum.version on ${head}."
  [[ "$version" == "$VERSION" ]] \
    || refuse_resume "$url" "$branch" "arcanum.version on ${head} is not ${VERSION}."
}

# With no open release pull request, sets RESUMING to 0 and nothing else. With
# one that can be resumed, sets RESUMING to 1, RELEASE_BRANCH, BASE_SHA,
# HEAD_SHA and PR_URL. Exits 1 otherwise.
resume_release_pr() {
  local prs branch url base head other main_sha
  RESUMING=0
  # fail only leaves the subshell here, so its status has to be passed on.
  prs="$(list_release_prs)" || exit $?
  [[ -n "$prs" ]] || return 0

  [[ "$prs" != *$'\n'* ]] || refuse_several "$prs"
  IFS=$'\t' read -r branch url base head <<<"$prs"

  other="$(parse_release_branch "$branch")"
  [[ "$other" == "$VERSION" ]] \
    || refuse_resume "$url" "$branch" "it releases ${other}, not ${VERSION}. Run again with ${other} to resume it."
  [[ "$DRY_RUN" -eq 0 ]] \
    || refuse_resume "$url" "$branch" "--dry-run cannot resume. Run again without it."
  [[ "$base" == "main" ]] || refuse_resume "$url" "$branch" "it does not target main."
  is_release_pr_url "$url" \
    || refuse_resume "$url" "$branch" "its URL is not a pull request of ${REPO_SLUG}."
  [[ "$head" =~ $SHA_REGEX ]] || refuse_resume "$url" "$branch" "its head is not a commit."

  main_sha="$(git rev-parse origin/main)" || fail 1 "could not read origin/main."
  [[ "$main_sha" =~ $SHA_REGEX ]] || fail 1 "origin/main is not a commit: ${main_sha}"
  check_release_commit "$url" "$branch" "$head" "$main_sha"

  RESUMING=1
  RELEASE_BRANCH="$(release_branch_name "$VERSION")"
  BASE_SHA="$main_sha"
  HEAD_SHA="$head"
  PR_URL="$url"
  echo "Resuming the release of ${VERSION}: ${PR_URL}"
  echo "  Head: ${HEAD_SHA}"
}
