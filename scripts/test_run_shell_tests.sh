#!/usr/bin/env bash
# Regression check for scripts/run_shell_tests.sh. Standalone, following the
# convention set by scripts/test_generate_tags_table.sh: a plain bash script
# with a fail() helper, exit non-zero on failure. Run by hand:
#   bash scripts/test_run_shell_tests.sh
# or with every other shell test through scripts/run_shell_tests.sh.
#
# Builds fixture roots under a temp dir and runs the runner against them.
# Cases:
#   1. Mixed root: PASS, FAIL, SKIP and TIMEOUT are each reported, the failing
#      output is shown, ignored files are not run, the summary names the
#      failures, the timed out test leaves no process behind, exit 1.
#   2. Root with only passing and skipped tests: exit 0.

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUNNER="${SCRIPT_DIR}/run_shell_tests.sh"
MARKER="stderr-marker-from-failing-test"

TMP_DIR=""
cleanup() {
  [[ -n "$TMP_DIR" && -d "$TMP_DIR" ]] && rm -rf "$TMP_DIR"
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  [[ -n "${OUTPUT:-}" ]] && printf 'runner output:\n%s\n' "$OUTPUT" >&2
  exit 1
}

assert_line() {
  local pattern="$1" count
  count="$(grep -c -E "$pattern" <<<"$OUTPUT")"
  [[ "$count" -eq 1 ]] || fail "expected exactly one line matching '$pattern', got $count"
}

TMP_DIR="$(mktemp -d)"
MIXED="${TMP_DIR}/mixed"
GREEN="${TMP_DIR}/green"
HANG_PID_FILE="${TMP_DIR}/hang.pid"

mkdir -p "$MIXED"/{a,b,c,d,e} "$MIXED/node_modules/x" "$GREEN"

# Passes only when run from the root with an empty stdin.
cat > "$MIXED/a/test_pass.sh" <<'FIXTURE'
[[ -f a/test_pass.sh ]] || exit 1
[[ -z "$(cat)" ]] || exit 1
exit 0
FIXTURE
cat > "$MIXED/b/test_fail.sh" <<FIXTURE
echo "$MARKER" >&2
exit 3
FIXTURE
cat > "$MIXED/c/test_skip.sh" <<'FIXTURE'
echo "SKIP: no widget"
exit 77
FIXTURE
cat > "$MIXED/d/test_hang.sh" <<FIXTURE
sleep 30 &
echo \$! > "$HANG_PID_FILE"
wait
FIXTURE
echo "exit 1" > "$MIXED/node_modules/x/test_ignored.sh"
echo "exit 1" > "$MIXED/e/not_a_test.sh"

# Case 1: mixed results.
started=$SECONDS
OUTPUT="$(SHELL_TEST_TIMEOUT=2 bash "$RUNNER" "$MIXED" 2>&1)"
status=$?
elapsed=$((SECONDS - started))

[[ "$status" -eq 1 ]] || fail "mixed root: expected exit 1, got $status"
[[ "$elapsed" -lt 20 ]] || fail "mixed root: took ${elapsed}s, the time limit was not enforced"

assert_line '^PASS  a/test_pass\.sh  \([0-9]+s\)$'
assert_line '^FAIL \(exit 3\)  b/test_fail\.sh  \([0-9]+s\)$'
assert_line '^SKIP  c/test_skip\.sh  \([0-9]+s\)$'
assert_line '^TIMEOUT  d/test_hang\.sh  \([0-9]+s\)$'

grep -A1 -E '^FAIL \(exit 3\)' <<<"$OUTPUT" | grep -q -x "    $MARKER" ||
  fail "mixed root: failing test output not printed under its line"

grep -q 'test_ignored' <<<"$OUTPUT" && fail "mixed root: a test under node_modules/ was run"
grep -q 'not_a_test' <<<"$OUTPUT" && fail "mixed root: a file not named test_*.sh was run"

summary="$(tail -n 1 <<<"$OUTPUT")"
expected="1 passed, 2 failed, 1 skipped; failing: b/test_fail.sh d/test_hang.sh"
[[ "$summary" == "$expected" ]] || fail "mixed root: unexpected summary '$summary'"

[[ -s "$HANG_PID_FILE" ]] || fail "mixed root: hanging fixture did not record its child PID"
hang_pid="$(cat "$HANG_PID_FILE")"
for _ in 1 2 3 4 5; do
  kill -0 "$hang_pid" 2>/dev/null || break
  sleep 1
done
kill -0 "$hang_pid" 2>/dev/null && fail "mixed root: child of the timed out test is still running"

# Case 2: passes and skips only.
cp "$MIXED/c/test_skip.sh" "$GREEN/test_skip.sh"
echo "exit 0" > "$GREEN/test_pass.sh"

OUTPUT="$(SHELL_TEST_TIMEOUT=20 bash "$RUNNER" "$GREEN" 2>&1)"
status=$?

[[ "$status" -eq 0 ]] || fail "green root: expected exit 0, got $status"
assert_line '^1 passed, 0 failed, 1 skipped$'

echo "PASS: run_shell_tests.sh"
