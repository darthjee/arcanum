#!/usr/bin/env bash
# Tests scripts/release.sh resuming an open release pull request: a resumed run
# through the tag, every way of refusing to resume (which leaves everything as
# it was) and the pull requests that are ignored. Uses a local bare origin and a
# stubbed gh. Standalone, run in CI through scripts/run_shell_tests.sh (the
# `shell-tests` job). Run by hand: bash scripts/test_release_resume.sh

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=scripts/release_test_fixture.sh
source "${SCRIPT_DIR}/release_test_fixture.sh"

export RELEASE_POLL_INTERVAL=0
export RELEASE_POLL_TIMEOUT=60

# pr_json <branch> <head> [base] [url] [cross repository]: one listed PR.
pr_json() {
  printf '{"headRefName":"%s","isCrossRepository":%s,"url":"%s","baseRefName":"%s","headRefOid":"%s"}' \
    "$1" "${5:-false}" "${4:-$PR}" "${3:-main}" "$2"
}

# push_release [version in the file] [subject]: pushes release/1.2.4 with one
# commit on origin/main, keeps the local branch and sets HEAD_SHA and
# STUB_PR_LIST to its open pull request.
push_release() {
  git -C "$WORK" switch --quiet -c release/1.2.4 --no-track origin/main
  echo "${1:-1.2.4}" >"${WORK}/arcanum.version"
  git -C "$WORK" commit --quiet -am "${2:-Bump version to 1.2.4}"
  push_head
  git -C "$WORK" switch --quiet main
}

# Pushes the current branch to release/1.2.4 and lists it as the open PR.
push_head() {
  HEAD_SHA="$(git -C "$WORK" rev-parse HEAD)"
  git -C "$WORK" push --quiet origin HEAD:refs/heads/release/1.2.4
  git -C "$WORK" fetch --quiet origin
  STUB_PR_LIST="[$(pr_json release/1.2.4 "$HEAD_SHA")]"
  export STUB_PR_LIST
}

# A green fixture with the release pull request already open.
open_fixture() {
  green_fixture "$1"
  push_release
}

gh_log_lacks() {
  case "$(cat "$GH_LOG")" in
    *"$2"*) fail "$1: unexpected gh call: $2" ;;
  esac
}

# resumes <label> <args...>: the run resumes and tags the merge of HEAD_SHA,
# without a new pull request or commit.
resumes() {
  local label="$1" local_before
  shift
  local_before="$(git -C "$WORK" for-each-ref refs/heads)"
  run_release "$@" --yes
  assert_eq "${label}: exit code" 0 "$STATUS"
  assert_contains "${label}: says so" "Resuming the release of 1.2.4: ${PR}" "$OUTPUT"
  assert_contains "${label}: head" "Head: ${HEAD_SHA}" "$OUTPUT"
  assert_eq "${label}: tagged the merge" "$(merged_sha)" "$(tagged_sha 1.2.4)"
  assert_eq "${label}: release branch unchanged" "$HEAD_SHA" \
    "$(git -C "$ORIGIN" rev-parse refs/heads/release/1.2.4)"
  assert_eq "${label}: local branches unchanged" "$local_before" \
    "$(git -C "$WORK" for-each-ref refs/heads)"
  assert_eq "${label}: still on main" main "$(git -C "$WORK" symbolic-ref --short HEAD)"
  gh_log_lacks "$label" "pr create"
}

# refused <label> <message> <args...>: exit 1 with the pull request, the reason
# and how to go on by hand; nothing changes.
refused() {
  local label="$1" message="$2" before
  shift 2
  before="$(snapshot)"
  : >"$GH_LOG"
  run_release "$@" --yes
  assert_eq "${label}: exit code" 1 "$STATUS"
  assert_contains "${label}: message" "$message" "$OUTPUT"
  assert_contains "${label}: PR URL" "$PR" "$OUTPUT"
  assert_contains "${label}: how to abandon" "gh pr close ${PR}" "$OUTPUT"
  assert_contains "${label}: how to finish" "docs/agents/release-runbook.md" "$OUTPUT"
  assert_eq "${label}: repository unchanged" "$before" "$(snapshot)"
  gh_log_lacks "$label" "pr create"
  gh_log_lacks "$label" "pr merge"
  gh_log_lacks "$label" "pr close"
}

open_fixture resume
resumes "patch" --patch

open_fixture explicit
git -C "$WORK" branch --quiet -D release/1.2.4
resumes "explicit version without the local branch" 1.2.4

open_fixture other-version
refused "other version" "it releases 1.2.4, not 1.3.0" --minor

open_fixture dry-run
refused "dry run" "--dry-run cannot resume" --patch --dry-run

open_fixture two-prs
STUB_PR_LIST="[$(pr_json release/1.2.4 "$HEAD_SHA"),$(pr_json release/3.0.0 "$HEAD_SHA" main https://github.com/darthjee/arcanum/pull/7)]"
refused "two release PRs" "more than one release pull request" --patch
assert_contains "two release PRs: the other URL" "gh pr close https://github.com/darthjee/arcanum/pull/7" "$OUTPUT"

open_fixture wrong-base
STUB_PR_LIST="[$(pr_json release/1.2.4 "$HEAD_SHA" develop)]"
refused "wrong base" "does not target main" --patch

open_fixture head-differs
STUB_PR_LIST="[$(pr_json release/1.2.4 "$(git -C "$WORK" rev-parse origin/main)")]"
refused "head differs from origin's branch" "is not at the pull request's head" --patch

open_fixture extra-commit
git -C "$WORK" switch --quiet release/1.2.4
git -C "$WORK" commit --quiet --allow-empty -m "Fix CI"
push_head
git -C "$WORK" switch --quiet main
refused "extra commit" "not exactly one commit on top of origin/main" --patch

open_fixture main-moved
git -C "$WORK" commit --quiet --allow-empty -m "Another change"
git -C "$WORK" push --quiet origin main
refused "main moved" "not exactly one commit on top of origin/main" --patch

green_fixture wrong-subject
push_release 1.2.4 "Release 1.2.4"
refused "wrong subject" "the subject of ${HEAD_SHA} is not" --patch

green_fixture wrong-version
push_release 1.2.5
refused "wrong arcanum.version" "arcanum.version on ${HEAD_SHA} is not 1.2.4" --patch

# A URL of another repository is neither printed nor put into a command.
open_fixture foreign-url
STUB_PR_LIST="[$(pr_json release/1.2.4 "$HEAD_SHA" main 'https://github.com/someone/else/pull/1')]"
before="$(snapshot)"
run_release --patch --yes
assert_eq "foreign URL: exit code" 1 "$STATUS"
assert_contains "foreign URL: message" "not a pull request of darthjee/arcanum" "$OUTPUT"
case "$OUTPUT" in
  *someone/else*) fail "foreign URL: it was printed" ;;
esac
assert_eq "foreign URL: repository unchanged" "$before" "$(snapshot)"

open_fixture list-fails
before="$(snapshot)"
STUB_PR_LIST_STATUS=1 run_release --patch --yes
assert_eq "failing pr list: exit code" 1 "$STATUS"
assert_contains "failing pr list: message" "could not list" "$OUTPUT"
assert_eq "failing pr list: repository unchanged" "$before" "$(snapshot)"
STUB_PR_LIST='[{"headRefName":"release/1.2.4"}]' run_release --patch --yes
assert_eq "malformed pr list: exit code" 1 "$STATUS"
assert_contains "malformed pr list: message" "could not read" "$OUTPUT"
assert_eq "malformed pr list: repository unchanged" "$before" "$(snapshot)"

# ignored <label> <branch> <cross repository>: a fresh release runs.
ignored() {
  green_fixture "$1"
  STUB_PR_LIST="[$(pr_json "$2" 0000000 main "$PR" "$3")]"
  export STUB_PR_LIST
  run_release --patch --yes
  assert_eq "$1: exit code" 0 "$STATUS"
  assert_contains "$1: opened a PR" "pr create" "$(cat "$GH_LOG")"
  case "$OUTPUT" in
    *Resuming*) fail "$1: resumed an ignored PR" ;;
  esac
}

ignored fork-pr release/1.2.4 true
ignored non-strict-branch release/v1.2.4 false

# Red CI stops with 3; once it is green, the same command resumes.
new_fixture red-then-green
STUB_PR_LIST='[]'
export STUB_PR_LIST
script_views "$(view "$TEST_FAILED")"
run_release --patch --yes
assert_eq "red: exit code" 3 "$STATUS"
assert_contains "red: how to resume" "run the script again with 1.2.4" "$OUTPUT"
HEAD_SHA="$(git -C "$ORIGIN" rev-parse refs/heads/release/1.2.4)"
STUB_PR_LIST="[$(pr_json release/1.2.4 "$HEAD_SHA")]"
: >"$GH_LOG"
run_release --patch --yes
assert_eq "still red: exit code" 3 "$STATUS"
assert_contains "still red: resumed" "Resuming the release of 1.2.4" "$OUTPUT"
script_views "$(view "$TEST_OK")"
rm "${VIEWS_DIR}/count"
resumes "green rerun" --patch

finish "release resume"
