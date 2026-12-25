#!/usr/bin/env bash
# Tests scripts/release.sh from the push to the green PR: opening it, the green
# rules over successive polls and every way of stopping, with its exit code.
# Uses a local bare origin and a stubbed gh with scripted "pr view" answers.
# Standalone, run in CI through scripts/run_shell_tests.sh (the `shell-tests`
# job). Run by hand: bash scripts/test_release_pr.sh

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=scripts/release_test_fixture.sh
source "${SCRIPT_DIR}/release_test_fixture.sh"

export RELEASE_POLL_INTERVAL=0
export RELEASE_POLL_TIMEOUT=60

PR="https://github.com/darthjee/arcanum/pull/99"
TEST_OK='{"__typename":"CheckRun","name":"test","status":"COMPLETED","conclusion":"SUCCESS"}'
TEST_FAILED='{"__typename":"CheckRun","name":"test","status":"COMPLETED","conclusion":"FAILURE"}'
TEST_RUNNING='{"__typename":"CheckRun","name":"test","status":"IN_PROGRESS","conclusion":""}'
STATUS_FAILED='{"__typename":"StatusContext","context":"ci/circleci: lint","state":"FAILURE"}'

# view <checks> [mergeable] [state] [head]: one "pr view" answer.
view() {
  printf '{"headRefOid":"%s","state":"%s","mergeable":"%s","statusCheckRollup":[%s]}\n' \
    "${4:-__HEAD__}" "${3:-OPEN}" "${2:-MERGEABLE}" "$1"
}

# script_views <answer...>: the successive answers of the current fixture.
script_views() {
  local answer n=0
  for answer in "$@"; do
    n=$((n + 1))
    printf '%s\n' "$answer" >"${VIEWS_DIR}/${n}"
  done
}

polls() {
  cat "${VIEWS_DIR}/count" 2>/dev/null || echo 0
}

# case_of <name> <exit code> <polls> <message> <answer...>: releases a patch
# against the scripted answers. An empty <polls> is not checked.
case_of() {
  local name="$1" code="$2" count="$3" message="$4"
  shift 4
  new_fixture "$name"
  script_views "$@"
  run_release --patch
  assert_eq "${name}: exit code" "$code" "$STATUS"
  assert_contains "${name}: message" "$message" "$OUTPUT"
  assert_contains "${name}: PR URL" "$PR" "$OUTPUT"
  [[ -z "$count" ]] || assert_eq "${name}: polls" "$count" "$(polls)"
  assert_eq "${name}: back on main" main "$(git -C "$WORK" symbolic-ref --short HEAD)"
}

case_of green 0 2 "done by hand" "$(view "$TEST_OK")"
assert_eq "green: pushed" "Bump version to 1.2.4" "$(git -C "$ORIGIN" log -1 --format=%s release/1.2.4)"
assert_contains "green: PR creation" \
  "pr create -R darthjee/arcanum --base main --head release/1.2.4 --title Bump version to 1.2.4 --body" \
  "$(cat "$GH_LOG")"
assert_contains "green: PR query" \
  "pr view ${PR} -R darthjee/arcanum --json headRefOid,state,mergeable,statusCheckRollup" "$(cat "$GH_LOG")"

# A green poll followed by anything else starts the count again.
case_of late-check 0 4 "is green" \
  "$(view "$TEST_OK")" "$(view "$TEST_OK,$TEST_RUNNING")" "$(view "$TEST_OK")"
case_of unknown-mergeable 0 3 "is green" "$(view "$TEST_OK" UNKNOWN)" "$(view "$TEST_OK")"
case_of pending-then-green 0 3 "is green" "$(view "$TEST_RUNNING")" "$(view "$TEST_OK")"

case_of red 3 1 "CI failed" "$(view "$TEST_FAILED")"
case_of red-status 3 1 "CI failed" "$(view "$TEST_OK,$STATUS_FAILED")"
case_of unknown-check-type 3 1 "CI failed" "$(view "$TEST_OK,{\"__typename\":\"Other\"}")"
case_of conflict 4 1 "conflicts" "$(view "$TEST_OK" CONFLICTING)"
case_of closed 5 1 "CLOSED" "$(view "$TEST_OK" MERGEABLE CLOSED)"
case_of merged 5 1 "MERGED" "$(view "$TEST_OK" UNKNOWN MERGED)"
case_of changed-head 5 2 "not the pushed" "$(view "$TEST_OK" MERGEABLE OPEN 0000000)"
case_of lagging-head 0 3 "is green" "$(view "$TEST_OK" MERGEABLE OPEN 0000000)" "$(view "$TEST_OK")"
case_of query-retried 0 4 "retrying" "FAIL" "not json" "$(view "$TEST_OK")"

RELEASE_POLL_TIMEOUT=1 case_of no-checks 5 "" "timed out" "$(view "")"
RELEASE_POLL_TIMEOUT=1 case_of query-always-fails 5 "" "timed out" "FAIL"
RELEASE_POLL_TIMEOUT=0 case_of one-green-only 5 1 "timed out" "$(view "$TEST_OK")"

new_fixture create-fails
STUB_PR_CREATE_STATUS=1 run_release --patch
assert_eq "failing pr create: exit code" 1 "$STATUS"
assert_contains "failing pr create: message" "already pushed" "$OUTPUT"
assert_eq "failing pr create: back on main" main "$(git -C "$WORK" symbolic-ref --short HEAD)"

new_fixture push-fails
printf '#!/bin/sh\nexit 1\n' >"${ORIGIN}/hooks/pre-receive"
chmod +x "${ORIGIN}/hooks/pre-receive"
run_release --patch
assert_eq "failing push: exit code" 1 "$STATUS"
assert_contains "failing push: branch" "current branch is release/1.2.4" "$OUTPUT"
case "$(cat "$GH_LOG")" in
  *"pr create"*) fail "failing push still opened a PR" ;;
esac

new_fixture bad-interval
before="$(snapshot)"
RELEASE_POLL_INTERVAL=soon run_release --patch
assert_eq "bad interval: exit code" 1 "$STATUS"
assert_eq "bad interval: repository unchanged" "$before" "$(snapshot)"

finish "release pull request"
