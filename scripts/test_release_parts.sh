#!/usr/bin/env bash
# Tests the side-effect free parts of scripts/release.sh: argument parsing and
# exit codes (release/args.sh), the release branch name (release/summary.sh)
# and the check classification (release/checks.sh). Standalone, run in CI
# through scripts/run_shell_tests.sh (the `shell-tests` job). Run by hand:
#   bash scripts/test_release_parts.sh

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PARTS_DIR="${SCRIPT_DIR}/release"

# shellcheck source=scripts/release/args.sh
source "${PARTS_DIR}/args.sh"
# shellcheck source=scripts/release/summary.sh
source "${PARTS_DIR}/summary.sh"
# shellcheck source=scripts/release/checks.sh
source "${PARTS_DIR}/checks.sh"

FAILURES=0

assert_eq() {
  local label="$1" expected="$2" actual="$3"
  if [[ "$expected" != "$actual" ]]; then
    echo "FAIL: ${label}: expected '${expected}', got '${actual}'" >&2
    FAILURES=$((FAILURES + 1))
  fi
}

# parsed <args...>: the globals parse_args sets, or "exit <code>".
parsed() {
  (
    parse_args "$@" >/dev/null 2>&1
    echo "version=${VERSION_ARG} kind=${BUMP_KIND} yes=${ASSUME_YES} dry=${DRY_RUN}"
  ) || echo "exit $?"
}

assert_eq "explicit version" "version=1.2.3 kind= yes=0 dry=0" "$(parsed 1.2.3)"
assert_eq "patch with flags" "version= kind=patch yes=1 dry=1" "$(parsed --yes --patch --dry-run)"
assert_eq "minor" "version= kind=minor yes=0 dry=0" "$(parsed --minor)"
assert_eq "major" "version= kind=major yes=0 dry=0" "$(parsed --major)"

for args in "" "--yes" "--dry-run --yes" "1.2.3 1.2.4" "--patch --minor" "1.2.3 --patch" \
  "--patch --patch" "--force 1.2.3" "-h" "v1.2.3" "1.2" "01.2.3" "1.02.3" "1.2.03" "1.2.3-rc1"; do
  # Word splitting is wanted: each entry is a whole command line.
  # shellcheck disable=SC2086
  assert_eq "rejects '${args}'" "exit 2" "$(parsed $args)"
done

usage_output="$( (parse_args --help) )"
assert_eq "--help exit code" "0" "$?"
case "$usage_output" in
  *"INCLUDING the one before the tag"*) ;;
  *) assert_eq "--help says --yes publishes" "INCLUDING the one before the tag" "$usage_output" ;;
esac

assert_eq "fail exit code" "exit 4" "$( (fail 4 boom) 2>/dev/null || echo "exit $?")"
assert_eq "fail without PR" "Error: boom" "$( (fail 1 boom) 2>&1)"
assert_eq "fail with PR" $'Error: boom\nPull request: URL' "$( (PR_URL=URL; fail 1 boom) 2>&1)"
assert_eq "fail with hint" $'Error: boom\nHINT' "$( (MANUAL_HINT=HINT; fail 1 boom) 2>&1)"

assert_eq "branch name" "release/1.2.3" "$(release_branch_name 1.2.3)"
assert_eq "parses branch" "10.0.3" "$(parse_release_branch release/10.0.3)"

# The shell metacharacters below must stay literal.
# shellcheck disable=SC2016
for name in "release/v1.2.3" "release/01.2.3" "release/1.2" "release/1.2.3-rc1" "release/1.2.3.4" \
  "release/1.2.3/x" "xrelease/1.2.3" "refs/heads/release/1.2.3" 'release/1.2.3;rm -rf x' \
  'release/$(id)' 'release/1.2.3$(id)' $'release/1.2.3\nrm' "release/" "main" ""; do
  output="$(parse_release_branch "$name")"
  assert_eq "rejects branch '${name}'" "1:" "$?:${output}"
done

# classify <line...>: each line is "kind|name|status|result".
classify() {
  local line
  for line in "$@"; do
    printf '%s\n' "${line//|/$'\t'}"
  done | classify_checks
}

TEST_OK="check|test|COMPLETED|SUCCESS"

assert_eq "test only" green "$(classify "$TEST_OK")"
assert_eq "all finished" green "$(classify "$TEST_OK" "check|a b|COMPLETED|NEUTRAL" \
  "check|c|COMPLETED|SKIPPED" "status|ci/circleci: test|-|SUCCESS")"
assert_eq "no input" pending "$(printf '' | classify_checks)"
assert_eq "test absent" pending "$(classify "check|other|COMPLETED|SUCCESS")"
assert_eq "status named test does not count" pending "$(classify "status|test|-|SUCCESS")"
assert_eq "test running" pending "$(classify "check|test|IN_PROGRESS|-")"
assert_eq "other queued" pending "$(classify "$TEST_OK" "check|x|QUEUED|-")"
assert_eq "status pending" pending "$(classify "$TEST_OK" "status|x|-|PENDING")"
assert_eq "status expected" pending "$(classify "$TEST_OK" "status|x|-|EXPECTED")"
assert_eq "test skipped" red "$(classify "check|test|COMPLETED|SKIPPED")"
assert_eq "test neutral" red "$(classify "check|test|COMPLETED|NEUTRAL")"

for result in FAILURE ERROR CANCELLED TIMED_OUT ACTION_REQUIRED STARTUP_FAILURE STALE SOMETHING -; do
  assert_eq "check ${result}" red "$(classify "$TEST_OK" "check|x|COMPLETED|${result}")"
  assert_eq "status ${result}" red "$(classify "$TEST_OK" "status|x|-|${result}")"
  assert_eq "test ${result}" red "$(classify "check|test|COMPLETED|${result}")"
done

assert_eq "unknown kind" red "$(classify "$TEST_OK" "other|x|COMPLETED|SUCCESS")"
assert_eq "red wins over pending" red "$(classify "check|x|QUEUED|-" "check|y|COMPLETED|FAILURE")"
assert_eq "Codacy failing" green "$(classify "$TEST_OK" "check|Codacy Static Code Analysis|COMPLETED|FAILURE")"
assert_eq "Codacy pending" green "$(classify "$TEST_OK" "status|Codacy/PR Quality Review|-|PENDING")"
assert_eq "only Codacy" pending "$(classify "check|Codacy|COMPLETED|SUCCESS")"
assert_eq "last line without newline" red "$(printf 'check\ttest\tCOMPLETED\tFAILURE' | classify_checks)"

if [[ $FAILURES -gt 0 ]]; then
  echo "${FAILURES} failure(s)" >&2
  exit 1
fi
echo "OK: release parts"
