# shellcheck shell=bash
# Globals set here are read by the other parts.
# shellcheck disable=SC2034
# The CI of the merge commit on main for scripts/release.sh, with the same
# green rules as for the pull request. Everything read from GitHub is untrusted
# data and is never evaluated. Meant to be sourced, not run.
#
# Globals read:  REPO_SLUG (release.sh), MERGE_SHA (merge.sh), POLL_INTERVAL,
#                POLL_TIMEOUT (pr.sh)
# Globals set:   MAIN_CHECKS, MAIN_TRUNCATED
# Functions used from other files:
#   fail (args.sh), classify_checks (checks.sh)

# The $names are GraphQL variables, not shell ones.
# shellcheck disable=SC2016
MAIN_CI_QUERY='query($owner: String!, $name: String!, $oid: GitObjectID!) {
  repository(owner: $owner, name: $name) {
    object(oid: $oid) {
      ... on Commit {
        oid
        statusCheckRollup {
          contexts(first: 100) {
            pageInfo { hasNextPage }
            nodes {
              __typename
              ... on CheckRun { name status conclusion }
              ... on StatusContext { context state }
            }
          }
        }
      }
    }
  }
}'

# The first line says whether the list is truncated; then one line per check, in
# the format of classify_checks. A null rollup means no checks yet. A missing
# object or another shape is an error.
MAIN_CI_FILTER='
  def field: if . == null or . == "" then "-" else tostring | gsub("[\t\r\n]"; " ") end;
  .data.repository.object
  | if type != "object" or (.oid | type) != "string" or (has("statusCheckRollup") | not) then error("not a commit") else . end
  | .statusCheckRollup
  | if . == null then "false"
    else .contexts
      | if (.pageInfo.hasNextPage | type) != "boolean" or (.nodes | type) != "array" then error("not a check list") else . end
      | (.pageInfo.hasNextPage | tostring),
        (.nodes[]
          | if .__typename == "CheckRun" then ["check", .name, .status, .conclusion]
            elif .__typename == "StatusContext" then ["status", .context, null, .state]
            else ["unknown", .__typename, null, null]
            end
          | map(field) | join("\t"))
    end'

# Sets MAIN_CHECKS and MAIN_TRUNCATED from one query, or returns 1.
query_main_ci() {
  local json answer
  json="$(gh api graphql -f query="$MAIN_CI_QUERY" -f owner="${REPO_SLUG%/*}" \
    -f name="${REPO_SLUG#*/}" -f oid="$MERGE_SHA")" || return 1
  answer="$(jq -r "$MAIN_CI_FILTER" <<<"$json")" || return 1
  [[ -n "$answer" ]] || return 1

  MAIN_TRUNCATED="${answer%%$'\n'*}"
  MAIN_CHECKS="$(sed 1d <<<"$answer")"
}

# Polls until two polls in a row are green. Exits 3 (red) or 5 (timeout).
wait_for_main_ci() {
  local started=$SECONDS greens=0 verdict
  echo "Waiting for CI on main at ${MERGE_SHA} (every ${POLL_INTERVAL}s, at most ${POLL_TIMEOUT}s)..."

  while true; do
    if ! query_main_ci; then
      echo "Warning: could not query the merge commit's checks; retrying." >&2
      greens=0
    else
      verdict="$(classify_checks <<<"$MAIN_CHECKS")"
      [[ "$verdict" != "red" ]] || fail 3 "CI failed on main."
      # A truncated list may hide a failure.
      if [[ "$verdict" == "green" && "$MAIN_TRUNCATED" == "false" ]]; then
        greens=$((greens + 1))
        [[ $greens -lt 2 ]] || return 0
      else
        greens=0
      fi
    fi

    [[ $((SECONDS - started)) -lt $POLL_TIMEOUT ]] \
      || fail 5 "timed out after ${POLL_TIMEOUT}s without green CI on main."
    sleep "$POLL_INTERVAL"
  done
}
