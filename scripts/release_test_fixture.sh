# shellcheck shell=bash
# Variables set here are read by the tests.
# shellcheck disable=SC2034
# Shared fixture for the end-to-end tests of scripts/release.sh: a temporary
# repository with a local bare origin, a stubbed bump script and a stubbed gh.
# Nothing here reaches GitHub. Meant to be sourced, not run.
#
# Globals read:  SCRIPT_DIR (the test)
# Globals set:   TMP_DIR, WORK, ORIGIN, GH_LOG, VIEWS_DIR, OUTPUT, STATUS,
#                FAILURES
#
# The stubbed bump writes its argument to arcanum.version; STUB_BUMP=fail or
# STUB_BUMP=noop change that. The stubbed gh logs each call to GH_LOG and reads
# STUB_AUTH_STATUS, STUB_PR_LIST, STUB_PR_LIST_STATUS and
# STUB_PR_CREATE_STATUS. Its n-th "pr view" answers with the file VIEWS_DIR/n
# (the last one repeats): "FAIL" fails the query, and __HEAD__ becomes the
# pushed release commit.

FAILURES=0
TMP_DIR="$(mktemp -d)" || exit 1
trap 'rm -rf "$TMP_DIR"' EXIT

mkdir -p "${TMP_DIR}/bin"
GH_LOG="${TMP_DIR}/gh.log"
export GH_LOG

cat >"${TMP_DIR}/bin/gh" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$GH_LOG"
case "$1 $2" in
  "auth status") exit "${STUB_AUTH_STATUS:-0}" ;;
  "pr list")
    printf '%s\n' "${STUB_PR_LIST:-[]}"
    exit "${STUB_PR_LIST_STATUS:-0}"
    ;;
  "pr create")
    [[ "${STUB_PR_CREATE_STATUS:-0}" -eq 0 ]] || exit "$STUB_PR_CREATE_STATUS"
    echo "https://github.com/darthjee/arcanum/pull/99"
    ;;
  "pr view")
    count=$(($(cat "${VIEWS_DIR}/count" 2>/dev/null || echo 0) + 1))
    echo "$count" >"${VIEWS_DIR}/count"
    file="${VIEWS_DIR}/${count}"
    while [[ ! -f "$file" ]]; do
      count=$((count - 1))
      file="${VIEWS_DIR}/${count}"
    done
    [[ "$(cat "$file")" != "FAIL" ]] || exit 1
    head="$(git --git-dir="$STUB_ORIGIN" for-each-ref --format='%(objectname)' refs/heads/release)"
    sed "s/__HEAD__/${head}/g" "$file"
    ;;
  *)
    echo "unexpected gh call: $*" >&2
    exit 1
    ;;
esac
STUB
chmod +x "${TMP_DIR}/bin/gh"

# The stubbed bump does not use tac, but the preflight wants it (stock macOS
# has none).
if ! command -v tac >/dev/null 2>&1; then
  printf '#!/usr/bin/env bash\nexec tail -r "$@"\n' >"${TMP_DIR}/bin/tac"
  chmod +x "${TMP_DIR}/bin/tac"
fi
PATH="${TMP_DIR}/bin:${PATH}"
export PATH

fail() {
  echo "FAIL: $*" >&2
  FAILURES=$((FAILURES + 1))
}

assert_eq() {
  [[ "$2" == "$3" ]] || fail "$1: expected '$2', got '$3'"
}

assert_contains() {
  case "$3" in
    *"$2"*) ;;
    *) fail "$1: '$2' not found in: $3" ;;
  esac
}

# new_fixture <name>: WORK is a clean checkout of main, one commit past the
# tag 1.2.3, pushed to ORIGIN.
new_fixture() {
  WORK="${TMP_DIR}/$1/work"
  ORIGIN="${TMP_DIR}/$1/origin.git"
  : >"$GH_LOG"
  VIEWS_DIR="${TMP_DIR}/$1/views"
  STUB_ORIGIN="$ORIGIN"
  export VIEWS_DIR STUB_ORIGIN
  mkdir -p "$VIEWS_DIR"

  git init --quiet --bare "$ORIGIN"
  git -C "$ORIGIN" symbolic-ref HEAD refs/heads/main
  git init --quiet "$WORK"
  git -C "$WORK" symbolic-ref HEAD refs/heads/main
  git -C "$WORK" config user.name "Release Test"
  git -C "$WORK" config user.email "release-test@example.com"
  git -C "$WORK" config commit.gpgsign false
  git -C "$WORK" config tag.gpgsign false
  git -C "$WORK" remote add origin "$ORIGIN"

  mkdir -p "${WORK}/scripts"
  cp -R "${SCRIPT_DIR}/release.sh" "${SCRIPT_DIR}/release" "${WORK}/scripts/"
  cat >"${WORK}/scripts/bump-version.sh" <<'STUB'
#!/usr/bin/env bash
case "${STUB_BUMP:-}" in
  fail) echo "stubbed bump failure" >&2; exit 1 ;;
  noop) exit 0 ;;
esac
printf '%s\n' "$1" >"$(dirname "$0")/../arcanum.version"
STUB
  chmod +x "${WORK}/scripts/bump-version.sh"
  echo "1.2.3" >"${WORK}/arcanum.version"

  git -C "$WORK" add -A
  git -C "$WORK" commit --quiet -m "Release 1.2.3"
  git -C "$WORK" tag -a -m "1.2.3" 1.2.3
  git -C "$WORK" commit --quiet --allow-empty -m "A change"
  git -C "$WORK" push --quiet origin main 1.2.3
  git -C "$WORK" fetch --quiet origin
}

# run_release <args...>: runs the fixture's release.sh, from outside it, with
# the bash running the test. Sets OUTPUT (stdout and stderr) and STATUS.
run_release() {
  STATUS=0
  OUTPUT="$(cd "$TMP_DIR" && "$BASH" "${WORK}/scripts/release.sh" "$@" 2>&1)" || STATUS=$?
}

# Everything a failed precondition must leave untouched.
snapshot() {
  git -C "$WORK" symbolic-ref --quiet HEAD || echo detached
  git -C "$WORK" rev-parse HEAD
  git -C "$WORK" for-each-ref refs/heads
  git -C "$WORK" status --porcelain --untracked-files=all
  git -C "$ORIGIN" for-each-ref
}

# Prints the test's verdict and exits.
finish() {
  if [[ $FAILURES -gt 0 ]]; then
    echo "${FAILURES} failure(s)" >&2
    exit 1
  fi
  echo "OK: $1"
}
