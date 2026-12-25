#!/usr/bin/env bash
# Tests the wait of scripts/release.sh for CI on the merge commit: the green
# rules over successive polls and every way of stopping. Uses a local bare
# origin and a stubbed gh with scripted "api graphql" answers. Standalone, run
# in CI through scripts/run_shell_tests.sh (the `shell-tests` job). Run by hand:
#   bash scripts/test_release_main_ci.sh

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=scripts/release_test_fixture.sh
source "${SCRIPT_DIR}/release_test_fixture.sh"

export RELEASE_POLL_INTERVAL=0
export RELEASE_POLL_TIMEOUT=60

NULL_ROLLUP='{"data":{"repository":{"object":{"oid":"__SHA__","statusCheckRollup":null}}}}'
NO_OBJECT='{"data":{"repository":{"object":null}}}'

polls() {
  cat "${VIEWS_DIR}/main-count" 2>/dev/null || echo 0
}

# case_of <name> <exit code> <polls> <message> <answer...>: releases a patch
# against the scripted answers. An empty <polls> is not checked.
case_of() {
  local name="$1" code="$2" count="$3" message="$4"
  shift 4
  green_fixture "$name"
  script_main "$@"
  run_release --patch --yes
  assert_eq "${name}: exit code" "$code" "$STATUS"
  assert_contains "${name}: message" "$message" "$OUTPUT"
  [[ -z "$count" ]] || assert_eq "${name}: polls" "$count" "$(polls)"
  if [[ "$code" -eq 0 ]]; then
    assert_eq "${name}: tagged" "$(merged_sha)" "$(tagged_sha 1.2.4)"
  else
    assert_eq "${name}: not tagged" "" "$(tagged_sha 1.2.4)"
    assert_manual_tag "$name"
  fi
}

PUBLISHES="release workflow now publishes"
OK="$(main_view "$TEST_OK")"

case_of green 0 2 "$PUBLISHES" "$OK"
assert_contains "query: variables" "-f owner=darthjee -f name=arcanum -f oid=$(merged_sha)" "$(cat "$GH_LOG")"
case_of pending-then-green 0 3 "$PUBLISHES" "$(main_view "$TEST_RUNNING")" "$OK"
case_of late-check 0 4 "$PUBLISHES" "$OK" "$(main_view "$TEST_OK,$TEST_RUNNING")" "$OK"
case_of null-rollup-then-green 0 3 "$PUBLISHES" "$NULL_ROLLUP" "$OK"
case_of query-retried 0 6 "retrying" "$OK" "FAIL" "not json" "$NO_OBJECT" "$OK"

case_of red 3 1 "CI failed on main" "$(main_view "$TEST_FAILED")"
case_of red-status 3 1 "CI failed on main" "$(main_view "$TEST_OK,$STATUS_FAILED")"
case_of red-truncated 3 1 "CI failed on main" "$(main_view "$TEST_FAILED" true)"

RELEASE_POLL_TIMEOUT=3 case_of pending 5 "" "without green CI on main" "$(main_view "$TEST_RUNNING")"
RELEASE_POLL_TIMEOUT=3 case_of no-checks 5 "" "without green CI on main" "$(main_view "")"
RELEASE_POLL_TIMEOUT=3 case_of truncated 5 "" "without green CI on main" "$(main_view "$TEST_OK" true)"
RELEASE_POLL_TIMEOUT=3 case_of query-fails 5 "" "without green CI on main" "FAIL"

finish "release CI on main"
