#!/usr/bin/env bash
# Wait, for a bounded time, on the CI check-runs of a PR's head commit
# Usage: wait_ci.sh <repo_path>
#
# Polling loop (5s sleep) over the GitHub Checks API for ALL check-runs
# on the PR's head commit, from any CI provider (no filtering by app
# slug, unlike majora's CircleCI-only cmd_wait_ci). Transient gh/api
# errors leave the poll undecided and it is retried. Each call is bounded
# by a deadline and can simply be re-run to resume waiting.
#
# Output: first line is one of the five outcomes below, exit code 0 for
# all of them. Each poll classifies the non-ignored check-runs of the
# current head commit, in this order:
#   failed  - some run completed with conclusion failure/cancelled/
#             timed_out; followed by those run names, one per line.
#   stuck   - some run completed with conclusion action_required/stale;
#             followed by those run names, one per line.
#   passed  - every run completed with conclusion success/neutral/
#             skipped.
#   timeout - CI is still undecided after the overall cap, measured from
#             the earliest started_at of the runs (followed by the names
#             of the runs not yet completed, one per line), or, when no
#             run has a started_at, from the head commit's committer
#             date. With zero check-runs no names follow.
#   pending - the poll is still undecided and this call's deadline has
#             elapsed; run the script again to keep waiting.
#
# When the current head commit has zero check-runs on the very first
# poll (no CI configured on the target repo at all) and the config key
# "auto-fix-all.ci_configured" (boolean, default true) resolves to
# false, the poll short-circuits straight to "passed" instead of
# waiting out the overall cap via the head commit's committer date —
# see commit_older_than_cap. With the default (true, or the key unset
# or not a valid boolean literal), zero check-runs are treated exactly
# as before: undecided until the commit is older than the cap, then
# "timeout". The key is read via config_chain_read, same tiers/precedence
# as ignored_check_patterns/ci_timeout_minutes below.
#
# Env: ARCANUM_WAIT_CI_DEADLINE_SECONDS is the per-call deadline in
# seconds (default 540, also used when the value is not a non-negative
# integer). 0 means a single poll.
#
# The overall cap is read, in minutes, from the config key
# "auto-fix-all.ci_timeout_minutes" through config_chain_read (default
# 60, also used when the value is not an integer >= 1).
#
# Check-runs whose name case-insensitively contains any pattern in the
# project's configured ignored_check_patterns are excluded entirely from
# the passed/failed/total accounting (neither blocking the PR nor required
# to pass). Patterns are read (relative to the current working directory)
# from the config key "auto-fix-all.ignored_check_patterns" (an array of
# regex strings) through config_chain_read, i.e. from whichever tiers
# shared/lib/config/keys.json allows for that key (local state, repo
# config, global config, in that precedence order) — see
# arcanum/_lib/config_chain.sh and docs/guides/arcanum-repo-config.md.
# If the key is not set anywhere, no patterns are ignored.

set -euo pipefail

export GH_INSECURE_SKIP_VERIFY=true

REPO_PATH="${1:?Usage: $0 <repo_path>}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=../../arcanum/_lib/repo_path.sh
source "${SCRIPT_DIR}/../../arcanum/_lib/repo_path.sh"
repo_path_enter "$REPO_PATH"

# shellcheck source=../../arcanum/_lib/config_chain.sh
source "${SCRIPT_DIR}/../../arcanum/_lib/config_chain.sh"

ignored_json=$(config_chain_read "." auto-fix-all ignored_check_patterns)
ignored_json="${ignored_json:-[]}"

timeout_minutes=$(config_chain_read "." auto-fix-all ci_timeout_minutes)
[[ "$timeout_minutes" =~ ^[0-9]+$ ]] && ((10#$timeout_minutes >= 1)) || timeout_minutes=60
CAP_SECONDS=$((10#$timeout_minutes * 60))

ci_configured_json=$(config_chain_read "." auto-fix-all ci_configured)
if [[ "$ci_configured_json" == "false" ]]; then
  ci_configured=false
else
  ci_configured=true
fi

DEADLINE_SECONDS="${ARCANUM_WAIT_CI_DEADLINE_SECONDS:-540}"
[[ "$DEADLINE_SECONDS" =~ ^[0-9]+$ ]] || DEADLINE_SECONDS=540
DEADLINE_SECONDS=$((10#$DEADLINE_SECONDS))

# shellcheck source=../../arcanum/_lib/origin.sh
source "${SCRIPT_DIR}/../../arcanum/_lib/origin.sh"

_ensure_gh_user
REPO_REF=$(get_repo_ref "$REPO_PATH")
REPO_SLUG=$(get_repo_path "$REPO_PATH")

branch=$(git branch --show-current)
PR_NUMBER=$(gh pr view -R "$REPO_REF" "$branch" --json number -q '.number' 2>/dev/null) || {
  echo "Error: no pull request found for the current branch on $REPO_REF" >&2
  exit 1
}
[[ -n "$PR_NUMBER" ]] || {
  echo "Error: no pull request found for the current branch on $REPO_REF" >&2
  exit 1
}

# Classifies one poll's filtered check-runs. First output line is
# "failed", "stuck", "passed", "timeout", "undecided", "no-checks" (zero
# check-runs at all) or "use-commit-date" (no started_at to measure the
# cap from); the following lines are the run names belonging to that
# outcome.
# shellcheck disable=SC2016  # $cap/$runs are jq variables
CLASSIFY_FILTER='
  def completed_as(conclusions):
    .status == "completed" and (.conclusion as $c | any(conclusions[]; . == $c));
  .check_runs as $runs
  | [$runs[] | select(completed_as(["failure", "cancelled", "timed_out"])) | .name] as $failed
  | [$runs[] | select(completed_as(["action_required", "stale"])) | .name] as $stuck
  | [$runs[] | select(.status != "completed") | .name] as $unfinished
  | [$runs[] | .started_at | select(. != null) | fromdateiso8601] as $starts
  | if ($failed | length) > 0 then "failed", $failed[]
    elif ($stuck | length) > 0 then "stuck", $stuck[]
    elif ($runs | length) > 0 and all($runs[]; completed_as(["success", "neutral", "skipped"])) then "passed"
    elif ($runs | length) == 0 then "no-checks"
    elif ($starts | length) == 0 then "use-commit-date", $unfinished[]
    elif now - ($starts | min) > $cap then "timeout", $unfinished[]
    else "undecided"
    end
'

# commit_older_than_cap <sha>
#   Succeeds only when <sha>'s committer date could be fetched and parsed
#   and is older than the cap; any failure counts as "not older".
commit_older_than_cap() {
  local commit_date expired

  commit_date=$(gh api "repos/${REPO_SLUG}/commits/$1" -q '.commit.committer.date' 2>/dev/null) || return 1
  expired=$(jq -n --arg date "$commit_date" --argjson cap "$CAP_SECONDS" \
    'now - ($date | fromdateiso8601) > $cap' 2>/dev/null) || return 1
  [[ "$expired" == "true" ]]
}

# poll_once
#   One poll of the PR's current head commit. Prints the outcome and
#   succeeds once decided; fails, printing nothing, while undecided
#   (including on any transient gh/jq error).
poll_once() {
  local sha checks filtered result outcome names

  sha=$(gh pr view "$PR_NUMBER" -R "$REPO_REF" --json headRefOid -q '.headRefOid' 2>/dev/null) || return 1

  checks=$(gh api "repos/${REPO_SLUG}/commits/${sha}/check-runs?per_page=100" 2>/dev/null) || return 1

  filtered=$(echo "$checks" | jq --argjson ignored "$ignored_json" \
    '.check_runs |= map(select(([$ignored[] as $p | (.name | test($p; "i"))] | any) | not))' \
    2>/dev/null) || return 1

  result=$(echo "$filtered" | jq -r --argjson cap "$CAP_SECONDS" "$CLASSIFY_FILTER" 2>/dev/null) || return 1
  outcome="${result%%$'\n'*}"

  case "$outcome" in
    failed | stuck | passed | timeout)
      printf '%s\n' "$result"
      ;;
    no-checks)
      if [[ "$ci_configured" == false ]]; then
        echo "passed"
      else
        commit_older_than_cap "$sha" || return 1
        echo "timeout"
      fi
      ;;
    use-commit-date)
      commit_older_than_cap "$sha" || return 1
      names="${result#"$outcome"}"
      printf 'timeout%s\n' "$names"
      ;;
    *)
      return 1
      ;;
  esac
}

start_seconds=$SECONDS

while true; do
  poll_once && exit 0

  if ((SECONDS - start_seconds >= DEADLINE_SECONDS)); then
    echo "pending"
    exit 0
  fi

  sleep 5
done
