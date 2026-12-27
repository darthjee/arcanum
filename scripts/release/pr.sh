# shellcheck shell=bash
# Globals set here are read by the other parts.
# shellcheck disable=SC2034
# The release pull request for scripts/release.sh: open it and poll it until
# green. Everything read from GitHub is untrusted data and is never evaluated.
# Meant to be sourced, not run.
#
# Globals read:  REPO_SLUG (release.sh), VERSION (preflight.sh), RELEASE_BRANCH,
#                HEAD_SHA (branch.sh or resume.sh), RELEASE_POLL_INTERVAL and
#                RELEASE_POLL_TIMEOUT (environment, optional)
# Globals set:   POLL_INTERVAL, POLL_TIMEOUT, PR_URL, PR_HEAD, PR_STATE,
#                PR_MERGEABLE, PR_CHECKS
# Functions used from other files:
#   fail (args.sh), classify_checks (checks.sh)

# The first line holds head, state and mergeable; then one line per check, in
# the format of classify_checks. An answer of another shape is an error.
PR_VIEW_FILTER='
  def field: if . == null or . == "" then "-" else tostring | gsub("[\t\r\n]"; " ") end;
  if (.headRefOid | type) != "string" or (.state | type) != "string" then error("not a pull request") else . end
  | ([.headRefOid, .state, .mergeable] | map(field) | join("\t")),
    ((.statusCheckRollup // [])[]
      | if .__typename == "CheckRun" then ["check", .name, .status, .conclusion]
        elif .__typename == "StatusContext" then ["status", .context, null, .state]
        else ["unknown", .__typename, null, null]
        end
      | map(field) | join("\t"))'

# Sets POLL_INTERVAL and POLL_TIMEOUT (seconds). Called before anything is
# changed, so a bad value can't stop the script halfway.
read_poll_settings() {
  local interval="${RELEASE_POLL_INTERVAL:-30}" timeout="${RELEASE_POLL_TIMEOUT:-1800}"
  [[ "$interval" =~ ^[0-9]+$ ]] \
    || fail 1 "RELEASE_POLL_INTERVAL must be a number of seconds, got: ${interval}"
  [[ "$timeout" =~ ^[0-9]+$ ]] \
    || fail 1 "RELEASE_POLL_TIMEOUT must be a number of seconds, got: ${timeout}"
  POLL_INTERVAL=$((10#$interval))
  POLL_TIMEOUT=$((10#$timeout))
}

# Opens the PR for the pushed release branch and sets PR_URL.
open_pr() {
  local output url pushed
  pushed="The branch ${RELEASE_BRANCH} is already pushed to origin: open the PR by hand, or delete the branch to start over."
  output="$(gh pr create -R "$REPO_SLUG" --base main --head "$RELEASE_BRANCH" \
    --title "Bump version to ${VERSION}" \
    --body "Release ${VERSION}, opened by \`scripts/release.sh\`.")" \
    || fail 1 "could not open the pull request. ${pushed}"
  url="${output##*$'\n'}"
  [[ "$url" == https://* ]] || fail 1 "gh did not print the pull request's URL. ${pushed}"
  PR_URL="$url"
  echo "Opened ${PR_URL}"
}

# Sets PR_HEAD, PR_STATE, PR_MERGEABLE and PR_CHECKS from one query, or
# returns 1.
query_pr() {
  local json answer
  json="$(gh pr view "$PR_URL" -R "$REPO_SLUG" \
    --json headRefOid,state,mergeable,statusCheckRollup)" || return 1
  answer="$(jq -r "$PR_VIEW_FILTER" <<<"$json")" || return 1
  [[ -n "$answer" ]] || return 1

  IFS=$'\t' read -r PR_HEAD PR_STATE PR_MERGEABLE <<<"$answer"
  PR_CHECKS="$(sed 1d <<<"$answer")"
}

# Polls until the PR is mergeable, its head is the pushed commit and two polls
# in a row are green. Exits 3 (red), 4 (conflict) or 5 otherwise.
wait_for_green() {
  local started=$SECONDS greens=0 moved=0 verdict
  echo "Waiting for CI (every ${POLL_INTERVAL}s, at most ${POLL_TIMEOUT}s)..."

  while true; do
    if ! query_pr; then
      echo "Warning: could not query the pull request; retrying." >&2
      greens=0
    elif [[ "$PR_STATE" != "OPEN" ]]; then
      fail 5 "the pull request is ${PR_STATE}: someone else closed or merged it."
    elif [[ "$PR_HEAD" != "$HEAD_SHA" ]]; then
      # Seen once, it may be GitHub lagging behind the push.
      greens=0
      moved=$((moved + 1))
      [[ $moved -lt 2 ]] \
        || fail 5 "the pull request's head is ${PR_HEAD}, not the pushed ${HEAD_SHA}."
    else
      moved=0
      [[ "$PR_MERGEABLE" != "CONFLICTING" ]] || fail 4 "the pull request has conflicts with main."
      verdict="$(classify_checks <<<"$PR_CHECKS")"
      [[ "$verdict" != "red" ]] || fail 3 "CI failed."
      if [[ "$verdict" == "green" && "$PR_MERGEABLE" == "MERGEABLE" ]]; then
        greens=$((greens + 1))
        [[ $greens -lt 2 ]] || return 0
      else
        greens=0
      fi
    fi

    [[ $((SECONDS - started)) -lt $POLL_TIMEOUT ]] \
      || fail 5 "timed out after ${POLL_TIMEOUT}s without a green pull request."
    sleep "$POLL_INTERVAL"
  done
}
