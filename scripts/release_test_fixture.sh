# shellcheck shell=bash
# Variables set here are read by the tests.
# shellcheck disable=SC2034
# Shared fixture for the end-to-end tests of scripts/release.sh: a temporary
# repository with a local bare origin, a stubbed bump script and a stubbed gh.
# Nothing here reaches GitHub. Meant to be sourced, not run.
#
# Globals read:  SCRIPT_DIR (the test), INPUT (optional: run_release's stdin,
#                empty by default, so a test never blocks on the terminal)
# Globals set:   TMP_DIR, WORK, ORIGIN, GH_LOG, VIEWS_DIR, OUTPUT, STATUS,
#                FAILURES, PR, TEST_OK, TEST_FAILED, TEST_RUNNING,
#                STATUS_FAILED
#
# The stubbed bump writes its argument to arcanum.version; STUB_BUMP=fail or
# STUB_BUMP=noop change that. The stubbed gh logs each call to GH_LOG and reads
# STUB_AUTH_STATUS, STUB_PR_LIST, STUB_PR_LIST_STATUS and
# STUB_PR_CREATE_STATUS; "pr list --state merged" reads STUB_MERGED_PR_LIST and
# STUB_MERGED_PR_LIST_STATUS instead. Its n-th "pr view" answers with the file VIEWS_DIR/n
# (the last one repeats): "FAIL" fails the query, and __HEAD__ becomes the
# pushed release commit.
#
# "pr merge" squash-merges the release branch into ORIGIN's main and records the
# merge commit in VIEWS_DIR/merged. STUB_MERGE changes that: "fail-before"
# fails without merging, "fail-after" merges and fails, "noop" succeeds without
# merging, "main-moves" adds a commit to main just before merging. A "pr view"
# asking for mergeCommit answers from that state, or with STUB_MERGE_VIEW
# (__HEAD__ as above).
# STUB_MOVE_MAIN_AT=<n> adds a commit to main on the n-th polling "pr view".
#
# The n-th "api graphql" answers with VIEWS_DIR/main-n, like the PR views
# (__SHA__ becomes the queried commit), and is green when there are none. An
# executable VIEWS_DIR/on-graphql runs once before the first answer, with the
# queried commit as its argument.

FAILURES=0
TMP_DIR="$(mktemp -d)" || exit 1
trap 'rm -rf "$TMP_DIR"' EXIT

mkdir -p "${TMP_DIR}/bin"
GH_LOG="${TMP_DIR}/gh.log"
export GH_LOG

cat >"${TMP_DIR}/bin/gh" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$GH_LOG"

export GIT_AUTHOR_NAME="Stub" GIT_AUTHOR_EMAIL="stub@example.com"
export GIT_COMMITTER_NAME="Stub" GIT_COMMITTER_EMAIL="stub@example.com"

bare() {
  git --git-dir="$STUB_ORIGIN" "$@"
}

# add_to_main <tree> <message>: commits <tree> on top of origin's main.
add_to_main() {
  local commit
  commit="$(bare commit-tree "$1" -p refs/heads/main -m "$2")" || exit 1
  bare update-ref refs/heads/main "$commit"
}

release_head() {
  bare for-each-ref --format='%(objectname)' refs/heads/release
}

# next_answer <prefix>: prints the file answering this call, the last one
# repeating, or nothing when there is none.
next_answer() {
  local count file
  count=$(($(cat "${VIEWS_DIR}/$1count" 2>/dev/null || echo 0) + 1))
  echo "$count" >"${VIEWS_DIR}/$1count"
  while [[ $count -gt 0 ]]; do
    file="${VIEWS_DIR}/$1${count}"
    if [[ -f "$file" ]]; then
      echo "$file"
      return 0
    fi
    count=$((count - 1))
  done
}

case "$1 $2" in
  "auth status") exit "${STUB_AUTH_STATUS:-0}" ;;
  "pr list")
    if [[ "$*" == *"--state merged"* ]]; then
      printf '%s\n' "${STUB_MERGED_PR_LIST:-[]}"
      exit "${STUB_MERGED_PR_LIST_STATUS:-0}"
    fi
    printf '%s\n' "${STUB_PR_LIST:-[]}"
    exit "${STUB_PR_LIST_STATUS:-0}"
    ;;
  "pr create")
    [[ "${STUB_PR_CREATE_STATUS:-0}" -eq 0 ]] || exit "$STUB_PR_CREATE_STATUS"
    echo "https://github.com/darthjee/arcanum/pull/99"
    ;;
  "pr view")
    head="$(release_head)"
    if [[ "$*" == *mergeCommit* ]]; then
      if [[ -n "${STUB_MERGE_VIEW:-}" ]]; then
        printf '%s\n' "${STUB_MERGE_VIEW//__HEAD__/$head}"
      elif [[ -f "${VIEWS_DIR}/merged" ]]; then
        printf '{"state":"MERGED","headRefOid":"%s","mergeCommit":{"oid":"%s"}}\n' \
          "$head" "$(cat "${VIEWS_DIR}/merged")"
      else
        printf '{"state":"OPEN","headRefOid":"%s","mergeCommit":null}\n' "$head"
      fi
      exit 0
    fi
    file="$(next_answer "")"
    if [[ "$(cat "${VIEWS_DIR}/count")" == "${STUB_MOVE_MAIN_AT:-}" ]]; then
      add_to_main "$(bare rev-parse 'refs/heads/main^{tree}')" "Someone else's change"
    fi
    [[ "$(cat "$file")" != "FAIL" ]] || exit 1
    sed "s/__HEAD__/${head}/g" "$file"
    ;;
  "pr merge")
    [[ "${STUB_MERGE:-}" != "fail-before" ]] || exit 1
    [[ "${STUB_MERGE:-}" != "noop" ]] || exit 0
    [[ "$*" == *"--squash --match-head-commit $(release_head)" ]] || exit 1
    [[ "${STUB_MERGE:-}" != "main-moves" ]] \
      || add_to_main "$(bare rev-parse 'refs/heads/main^{tree}')" "Someone else's change"
    add_to_main "$(bare rev-parse "$(release_head)^{tree}")" "Squashed release"
    bare rev-parse refs/heads/main >"${VIEWS_DIR}/merged"
    [[ "${STUB_MERGE:-}" != "fail-after" ]] || exit 1
    ;;
  "api graphql")
    sha=""
    for arg in "$@"; do
      [[ "$arg" != oid=* ]] || sha="${arg#oid=}"
    done
    if [[ -x "${VIEWS_DIR}/on-graphql" ]]; then
      "${VIEWS_DIR}/on-graphql" "$sha" >/dev/null || exit 1
      rm "${VIEWS_DIR}/on-graphql"
    fi
    file="$(next_answer "main-")"
    if [[ -z "$file" ]]; then
      printf '{"data":{"repository":{"object":{"oid":"%s","statusCheckRollup":{"contexts":{"pageInfo":{"hasNextPage":false},"nodes":[{"__typename":"CheckRun","name":"test","status":"COMPLETED","conclusion":"SUCCESS"}]}}}}}}\n' "$sha"
      exit 0
    fi
    [[ "$(cat "$file")" != "FAIL" ]] || exit 1
    sed "s/__SHA__/${sha}/g" "$file"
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
# the bash running the test and INPUT on stdin. Sets OUTPUT (stdout and stderr)
# and STATUS.
run_release() {
  STATUS=0
  printf '%s' "${INPUT:-}" >"${TMP_DIR}/input"
  OUTPUT="$(cd "$TMP_DIR" && "$BASH" "${WORK}/scripts/release.sh" "$@" <"${TMP_DIR}/input" 2>&1)" \
    || STATUS=$?
}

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

# main_view <checks> [hasNextPage]: one "api graphql" answer.
main_view() {
  printf '{"data":{"repository":{"object":{"oid":"__SHA__","statusCheckRollup":{"contexts":{"pageInfo":{"hasNextPage":%s},"nodes":[%s]}}}}}}\n' \
    "${2:-false}" "$1"
}

# script_views <answer...>: the successive "pr view" answers of the current
# fixture.
script_views() {
  local answer n=0
  for answer in "$@"; do
    n=$((n + 1))
    printf '%s\n' "$answer" >"${VIEWS_DIR}/${n}"
  done
}

# script_main <answer...>: the same for "api graphql".
script_main() {
  local answer n=0
  for answer in "$@"; do
    n=$((n + 1))
    printf '%s\n' "$answer" >"${VIEWS_DIR}/main-${n}"
  done
}

# green_fixture <name>: a fixture whose pull request is green.
green_fixture() {
  new_fixture "$1"
  script_views "$(view "$TEST_OK")"
}

# merged_pr_json [url] [base] [head] [merge commit, "null" for none] [branch]
# [cross repository]: one listed merged PR, by default the one of merged_release.
merged_pr_json() {
  local merge="${4:-$MERGE_SHA}" commit=null
  [[ "$merge" == "null" ]] || commit="{\"oid\":\"${merge}\"}"
  printf '{"headRefName":"%s","isCrossRepository":%s,"url":"%s","baseRefName":"%s","headRefOid":"%s","mergeCommit":%s}' \
    "${5:-release/1.2.4}" "${6:-false}" "${1:-$PR}" "${2:-main}" "${3:-$HEAD_SHA}" "$commit"
}

# merged_release [main moves during the merge: yes]: the release of 1.2.4 as
# GitHub leaves it after a squash merge with no tag: release/1.2.4,
# refs/pull/99/head and the squash commit on main. Built in another clone, so
# WORK has to fetch it all. Sets HEAD_SHA, MERGE_SHA and STUB_MERGED_PR_LIST.
merged_release() {
  local other="${ORIGIN%/origin.git}/other"
  git clone --quiet "$ORIGIN" "$other"
  git -C "$other" config user.name "Release Test"
  git -C "$other" config user.email "release-test@example.com"
  git -C "$other" config commit.gpgsign false
  git -C "$other" switch --quiet -c release/1.2.4
  echo "1.2.4" >"${other}/arcanum.version"
  git -C "$other" commit --quiet -am "Bump version to 1.2.4"
  HEAD_SHA="$(git -C "$other" rev-parse HEAD)"
  git -C "$other" push --quiet origin HEAD:refs/heads/release/1.2.4 HEAD:refs/pull/99/head
  git -C "$other" switch --quiet main
  if [[ "${1:-}" == "yes" ]]; then
    git -C "$other" commit --quiet --allow-empty -m "Someone else's change"
  fi
  git -C "$other" checkout --quiet "$HEAD_SHA" -- arcanum.version
  git -C "$other" commit --quiet -m "Bump version to 1.2.4 (#99)"
  MERGE_SHA="$(git -C "$other" rev-parse HEAD)"
  git -C "$other" push --quiet origin main
  echo "$MERGE_SHA" >"${VIEWS_DIR}/merged"
  STUB_MERGED_PR_LIST="[$(merged_pr_json)]"
  export STUB_MERGED_PR_LIST
}

# The commit the stubbed merge put on main, or nothing.
merged_sha() {
  cat "${VIEWS_DIR}/merged" 2>/dev/null || true
}

# The commit origin's tag <version> points to, or nothing.
tagged_sha() {
  git -C "$ORIGIN" rev-parse --verify --quiet "refs/tags/$1^{commit}" || true
}

# assert_manual_tag <label>: OUTPUT holds the commands to finish by hand.
assert_manual_tag() {
  local sha
  sha="$(merged_sha)"
  assert_contains "$1: PR URL" "$PR" "$OUTPUT"
  assert_contains "$1: how to resume" "run the script again with 1.2.4" "$OUTPUT"
  assert_contains "$1: CI URL" "https://github.com/darthjee/arcanum/commit/${sha}" "$OUTPUT"
  assert_contains "$1: manual tag" "git tag -a -m 1.2.4 1.2.4 ${sha}" "$OUTPUT"
  assert_contains "$1: manual push" "git push --no-follow-tags origin refs/tags/1.2.4" "$OUTPUT"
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
