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
#   3. Hostile outer environment: tests see an isolated HOME and
#      CLAUDE_CONFIG_DIR, GIT_CONFIG_NOSYSTEM=1, and neither GIT_CONFIG_GLOBAL
#      nor XDG_CONFIG_HOME; the temporary directory is removed afterwards.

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

# Case 3: the outer environment does not reach the tests.
ISOLATED="${TMP_DIR}/isolated"
HOSTILE="${TMP_DIR}/hostile"
SEEN_HOME_FILE="${TMP_DIR}/seen.home"
mkdir -p "$ISOLATED" "$HOSTILE/home" "$HOSTILE/claude" "$HOSTILE/xdg/git"
printf '[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = false\n' > "$HOSTILE/home/.gitconfig"
cp "$HOSTILE/home/.gitconfig" "$HOSTILE/xdg/git/config"

cat > "$ISOLATED/test_env.sh" <<FIXTURE
die() { echo "\$*"; exit 1; }
[[ "\$HOME" != "$HOSTILE/home" ]] || die "HOME not replaced"
[[ -d "\$HOME" && -z "\$(ls -A "\$HOME")" ]] || die "HOME is not an empty directory"
[[ "\$CLAUDE_CONFIG_DIR" != "$HOSTILE/claude" ]] || die "CLAUDE_CONFIG_DIR not replaced"
[[ "\$(dirname "\$CLAUDE_CONFIG_DIR")" == "\$(dirname "\$HOME")" ]] ||
  die "CLAUDE_CONFIG_DIR is not next to HOME"
[[ ! -e "\$CLAUDE_CONFIG_DIR" || -z "\$(ls -A "\$CLAUDE_CONFIG_DIR")" ]] ||
  die "CLAUDE_CONFIG_DIR is not empty"
[[ "\${GIT_CONFIG_NOSYSTEM:-}" == "1" ]] || die "GIT_CONFIG_NOSYSTEM is not 1"
[[ -z "\${GIT_CONFIG_GLOBAL+set}" ]] || die "GIT_CONFIG_GLOBAL is set"
[[ -z "\${XDG_CONFIG_HOME+set}" ]] || die "XDG_CONFIG_HOME is set"
echo "\$HOME" > "$SEEN_HOME_FILE"
FIXTURE

OUTPUT="$(HOME="$HOSTILE/home" CLAUDE_CONFIG_DIR="$HOSTILE/claude" \
  GIT_CONFIG_GLOBAL="$HOSTILE/home/.gitconfig" XDG_CONFIG_HOME="$HOSTILE/xdg" \
  GIT_CONFIG_NOSYSTEM=0 SHELL_TEST_TIMEOUT=20 bash "$RUNNER" "$ISOLATED" 2>&1)"
status=$?

[[ "$status" -eq 0 ]] || fail "isolated root: expected exit 0, got $status"
assert_line '^1 passed, 0 failed, 0 skipped$'
[[ -s "$SEEN_HOME_FILE" ]] || fail "isolated root: fixture did not record its HOME"
seen_home="$(cat "$SEEN_HOME_FILE")"
[[ ! -e "$seen_home" ]] || fail "isolated root: temporary HOME was not removed"

echo "PASS: run_shell_tests.sh"
