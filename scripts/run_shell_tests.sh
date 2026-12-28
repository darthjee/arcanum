#!/usr/bin/env bash
# Runs every standalone test_*.sh shell test in the repository.
#
# Usage: scripts/run_shell_tests.sh [<root>]
#
# <root> defaults to the repository root (resolved from this script's location).
# Every regular file named test_*.sh under <root>, outside node_modules/ and
# .git/, runs in LC_ALL=C order as `bash <relative path>`, with <root> as cwd
# and stdin from /dev/null.
#
# A test's exit code decides its result:
#   0      PASS
#   77     SKIP (the test prints "SKIP: <reason>" first)
#   other  FAIL
# A test running longer than SHELL_TEST_TIMEOUT seconds (default 600) is killed
# together with its process group and reported as TIMEOUT.
#
# Tests run isolated from the developer's arcanum and git configuration:
#   HOME                 an empty directory in the runner's temporary directory
#   CLAUDE_CONFIG_DIR    an absent directory in that same temporary directory
#   GIT_CONFIG_NOSYSTEM  1
#   GIT_CONFIG_GLOBAL    unset (/dev/null would override the .gitconfig of tests
#                        that set their own HOME)
#   XDG_CONFIG_HOME      unset
# A test run directly with `bash <path>` is not isolated.
#
# Exits 0 when no test failed or timed out (skips are allowed), 1 otherwise.
# Must keep working on bash 3.2 (macOS), and must not rely on a `timeout` binary.

# No `-e`: test failures are collected, not fatal.
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="${1:-$SCRIPT_DIR/..}"
TIME_LIMIT="${SHELL_TEST_TIMEOUT:-600}"
SKIP_STATUS=77

case "$TIME_LIMIT" in
  ''|*[!0-9]*|0)
    echo "SHELL_TEST_TIMEOUT must be a positive integer, got: $TIME_LIMIT" >&2
    exit 1
    ;;
esac

cd "$ROOT" || exit 1

WORK_DIR="$(mktemp -d)" || exit 1
OUTPUT_FILE="$WORK_DIR/output"
TIMEOUT_MARKER="$WORK_DIR/timed_out"
TEST_PID=""
WATCHER_PID=""

# Kills the whole process group led by the given PID, if any of it is alive.
kill_group() {
  local signal="$1" pid="$2"
  [ -n "$pid" ] || return 0
  kill "-$signal" -- "-$pid" 2>/dev/null || true
}

cleanup() {
  kill_group KILL "$TEST_PID"
  kill_group KILL "$WATCHER_PID"
  rm -rf "$WORK_DIR"
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Isolated environment inherited by every test (see the header).
mkdir "$WORK_DIR/home" || exit 1
export HOME="$WORK_DIR/home"
export CLAUDE_CONFIG_DIR="$WORK_DIR/claude"
export GIT_CONFIG_NOSYSTEM=1
unset GIT_CONFIG_GLOBAL XDG_CONFIG_HOME

# Runs one test under the time limit, leaving its output in OUTPUT_FILE and its
# exit code in TEST_STATUS. TIMEOUT_MARKER exists afterwards if it was killed.
run_test() {
  local test_file="$1"
  rm -f "$TIMEOUT_MARKER"

  # Job control gives each background job its own process group, so the test
  # and everything it spawned can be killed at once.
  set -m
  bash "$test_file" </dev/null >"$OUTPUT_FILE" 2>&1 &
  TEST_PID=$!
  (
    sleep "$TIME_LIMIT"
    : >"$TIMEOUT_MARKER"
    kill -TERM -- "-$TEST_PID"
    sleep 2
    kill -KILL -- "-$TEST_PID"
  ) </dev/null >/dev/null 2>&1 &
  WATCHER_PID=$!
  set +m

  wait "$TEST_PID" 2>/dev/null
  TEST_STATUS=$?

  kill_group KILL "$WATCHER_PID"
  wait "$WATCHER_PID" 2>/dev/null
  # Stragglers of a timed out test must not outlive it.
  [ -e "$TIMEOUT_MARKER" ] && kill_group KILL "$TEST_PID"

  TEST_PID=""
  WATCHER_PID=""
}

print_output() {
  awk '{ print "    " $0 }' "$OUTPUT_FILE"
}

passed=0
failed=0
skipped=0
failing_paths=""

test_files=()
while IFS= read -r test_file; do
  test_files+=("${test_file#./}")
done < <(find . \( -name node_modules -o -name .git \) -prune -o -type f -name 'test_*.sh' -print | LC_ALL=C sort)

# The `+` expansion keeps an empty array from tripping `set -u` on bash 3.2.
for test_file in ${test_files[@]+"${test_files[@]}"}; do
  started=$SECONDS
  run_test "$test_file"
  duration=$((SECONDS - started))

  if [ -e "$TIMEOUT_MARKER" ]; then
    result="TIMEOUT"
  elif [ "$TEST_STATUS" -eq 0 ]; then
    result="PASS"
  elif [ "$TEST_STATUS" -eq "$SKIP_STATUS" ]; then
    result="SKIP"
  else
    result="FAIL (exit $TEST_STATUS)"
  fi

  printf '%s  %s  (%ss)\n' "$result" "$test_file" "$duration"

  case "$result" in
    PASS) passed=$((passed + 1)) ;;
    SKIP) skipped=$((skipped + 1)) ;;
    *)
      failed=$((failed + 1))
      failing_paths="$failing_paths $test_file"
      print_output
      ;;
  esac
done

summary="$passed passed, $failed failed, $skipped skipped"
if [ "$failed" -gt 0 ]; then
  echo "$summary; failing:$failing_paths"
  exit 1
fi

echo "$summary"
