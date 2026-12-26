#!/usr/bin/env bash
# Tests scripts/release.sh resuming a release whose pull request was merged but
# never tagged: the runs that tag the merge commit, and every way of refusing or
# stopping, which leaves origin and the local branches as they were. Uses a
# local bare origin and a stubbed gh. Standalone, run in CI through
# scripts/run_shell_tests.sh (the `shell-tests` job). Run by hand:
# bash scripts/test_release_resume_merged.sh

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=scripts/release_test_fixture.sh
source "${SCRIPT_DIR}/release_test_fixture.sh"

export RELEASE_POLL_INTERVAL=0
export RELEASE_POLL_TIMEOUT=60

RUN_AGAIN="Run release.sh 1.2.4 to finish it."
OTHER_PR="https://github.com/darthjee/arcanum/pull/7"

# merged_fixture <name> [main moves during the merge: yes]
merged_fixture() {
  new_fixture "$1"
  merged_release "${2:-}"
}

gh_log_lacks() {
  case "$(cat "$GH_LOG")" in
    *"$2"*) fail "$1: unexpected gh call: $2" ;;
  esac
}

output_lacks() {
  case "$OUTPUT" in
    *"$2"*) fail "$1: unexpected output: $2" ;;
  esac
}

# only_reads <label>: no pull request was created, merged or closed.
only_reads() {
  gh_log_lacks "$1" "pr create"
  gh_log_lacks "$1" "pr merge"
  gh_log_lacks "$1" "pr close"
}

# resumes <label> <args...>: the run tags MERGE_SHA, and nothing else changes
# but the tag.
resumes() {
  local label="$1" local_before main_before
  shift
  local_before="$(git -C "$WORK" for-each-ref refs/heads)"
  main_before="$(git -C "$ORIGIN" rev-parse refs/heads/main)"
  run_release "$@" --yes
  assert_eq "${label}: exit code" 0 "$STATUS"
  assert_contains "${label}: says so" "Resuming the merged release of 1.2.4: ${PR}" "$OUTPUT"
  assert_contains "${label}: waits for CI" "Waiting for CI on main at ${MERGE_SHA}" "$OUTPUT"
  assert_eq "${label}: tagged the merge" "$MERGE_SHA" "$(tagged_sha 1.2.4)"
  assert_eq "${label}: main unchanged" "$main_before" "$(git -C "$ORIGIN" rev-parse refs/heads/main)"
  assert_eq "${label}: local branches unchanged" "$local_before" \
    "$(git -C "$WORK" for-each-ref refs/heads)"
  only_reads "$label"
}

# refused <label> <message> <args...>: exit 1 with the reason before the CI
# wait; nothing changes.
refused() {
  local label="$1" message="$2" before
  shift 2
  before="$(snapshot)"
  : >"$GH_LOG"
  run_release "$@" --yes
  assert_eq "${label}: exit code" 1 "$STATUS"
  assert_contains "${label}: message" "$message" "$OUTPUT"
  assert_eq "${label}: repository unchanged" "$before" "$(snapshot)"
  gh_log_lacks "$label" "api graphql"
  only_reads "$label"
}

# refused_with_pr <label> <message> <args...>: refused, with the PR URL.
refused_with_pr() {
  refused "$@"
  assert_contains "$1: PR URL" "Pull request: ${PR}" "$OUTPUT"
}

merged_fixture resume
resumes "explicit version" 1.2.4
output_lacks "main at the merge" "ahead of the merge commit"

merged_fixture ahead
git -C "${TMP_DIR}/ahead/other" commit --quiet --allow-empty -m "Later change"
git -C "${TMP_DIR}/ahead/other" push --quiet origin main
resumes "main past the merge" 1.2.4
assert_contains "main past the merge: how far" "origin/main is 1 commit(s) ahead of the merge commit" "$OUTPUT"

merged_fixture branch-deleted
git -C "$ORIGIN" update-ref -d refs/heads/release/1.2.4
resumes "release branch deleted" 1.2.4

merged_fixture open-pr-too
STUB_PR_LIST="$(printf '[{"headRefName":"release/1.3.0","isCrossRepository":false,"url":"%s","baseRefName":"main","headRefOid":"%s"}]' \
  "$OTHER_PR" "$HEAD_SHA")"
export STUB_PR_LIST
resumes "with an open release PR" 1.2.4
gh_log_lacks "with an open release PR" "--state open"
unset STUB_PR_LIST

merged_fixture declined
before="$(snapshot)"
INPUT=$'n\n' run_release 1.2.4
assert_eq "declined: exit code" 1 "$STATUS"
assert_contains "declined: message" "the tag was not confirmed" "$OUTPUT"
assert_eq "declined: repository unchanged" "$before" "$(snapshot)"
assert_eq "declined: no tag" "" "$(tagged_sha 1.2.4)"

merged_fixture red
script_main "$(main_view "$TEST_FAILED")"
before="$(snapshot)"
run_release 1.2.4 --yes
assert_eq "red CI: exit code" 3 "$STATUS"
assert_contains "red CI: manual" "it has to be handled manually" "$OUTPUT"
assert_manual_tag "red CI"
assert_eq "red CI: repository unchanged" "$before" "$(snapshot)"

for bump in --patch --minor --major; do
  merged_fixture "bump${bump}"
  refused_with_pr "${bump}" "$RUN_AGAIN" "$bump"
done

merged_fixture other-version
refused_with_pr "other version" "$RUN_AGAIN" 1.3.0

merged_fixture dry-run
refused_with_pr "dry run" "--dry-run cannot resume" 1.2.4 --dry-run

merged_fixture higher-tag
git -C "$WORK" push --quiet origin 'refs/tags/1.2.3:refs/tags/1.10.0'
refused_with_pr "higher tag" "the higher tag 1.10.0 is already on origin" 1.2.4

merged_fixture several
STUB_MERGED_PR_LIST="[$(merged_pr_json),$(merged_pr_json "$OTHER_PR")]"
refused "several matches" "more than one merged release pull request" 1.2.4
assert_contains "several matches: first URL" "$PR" "$OUTPUT"
assert_contains "several matches: second URL" "$OTHER_PR" "$OUTPUT"

merged_fixture wrong-base
STUB_MERGED_PR_LIST="[$(merged_pr_json "$PR" develop)]"
refused_with_pr "wrong base" "does not target main" 1.2.4

merged_fixture foreign-url
STUB_MERGED_PR_LIST="[$(merged_pr_json https://github.com/someone/else/pull/1)]"
refused "foreign URL" "not a pull request of darthjee/arcanum" 1.2.4
output_lacks "foreign URL" "someone/else"

merged_fixture bad-head
STUB_MERGED_PR_LIST="[$(merged_pr_json "$PR" main 'HEAD;id')]"
refused_with_pr "head not a SHA" "its head is not a commit" 1.2.4

merged_fixture no-merge-commit
STUB_MERGED_PR_LIST="[$(merged_pr_json "$PR" main "$HEAD_SHA" null)]"
refused_with_pr "no merge commit" "it has no merge commit yet" 1.2.4
assert_contains "no merge commit: hint" "Try again" "$OUTPUT"

merged_fixture no-pull-ref
git -C "$ORIGIN" update-ref -d refs/pull/99/head
refused_with_pr "no pull ref" "could not fetch the pull request's head" 1.2.4

merged_fixture merge-off-main
STUB_MERGED_PR_LIST="[$(merged_pr_json "$PR" main "$HEAD_SHA" "$HEAD_SHA")]"
refused_with_pr "merge commit not on main" "is not on origin/main" 1.2.4

merged_fixture wrong-version
STUB_MERGED_PR_LIST="[$(merged_pr_json "$PR" main "$HEAD_SHA" "$(git -C "$WORK" rev-parse HEAD)")]"
refused_with_pr "wrong version on the merge commit" "is 1.2.3, not 1.2.4" 1.2.4

merged_fixture moved-during-merge yes
refused_with_pr "main moved during the merge" "main moved during the merge" 1.2.4

# The local tag is only looked at when tagging, after the CI wait.
merged_fixture local-tag
git -C "$WORK" tag 1.2.4 HEAD
before="$(snapshot)"
run_release 1.2.4 --yes
assert_eq "tag on another commit: exit code" 1 "$STATUS"
assert_contains "tag on another commit: message" "tags are never moved" "$OUTPUT"
assert_eq "tag on another commit: repository unchanged" "$before" "$(snapshot)"
assert_eq "tag on another commit: not pushed" "" "$(tagged_sha 1.2.4)"

merged_fixture list-fails
STUB_MERGED_PR_LIST_STATUS=1 refused "failing pr list" "could not list the merged" 1.2.4
STUB_MERGED_PR_LIST='[{"headRefName":"release/1.2.4"}]' \
  refused "malformed pr list" "could not read the list of merged" 1.2.4

# ignored <label> <branch> <cross repository>: as if there were no merged PR.
ignored() {
  merged_fixture "$1"
  STUB_MERGED_PR_LIST="[$(merged_pr_json "$PR" main "$HEAD_SHA" "$MERGE_SHA" "$2" "$3")]"
  refused "$1" "Tag it first" 1.2.4
}

ignored fork-pr release/1.2.4 true
ignored wrong-branch release/1.2.4-fix false

merged_fixture no-match
STUB_MERGED_PR_LIST='[]'
refused "no merged PR" "Tag it first" --patch

# Red CI right after the merge stops with 3; the same version then resumes.
green_fixture red-then-resume
unset STUB_MERGED_PR_LIST
script_main "$(main_view "$TEST_FAILED")"
run_release --patch --yes
assert_eq "red after the merge: exit code" 3 "$STATUS"
assert_manual_tag "red after the merge"
HEAD_SHA="$(git -C "$ORIGIN" rev-parse refs/heads/release/1.2.4)"
MERGE_SHA="$(merged_sha)"
git -C "$ORIGIN" update-ref refs/pull/99/head "$HEAD_SHA"
STUB_MERGED_PR_LIST="[$(merged_pr_json)]"
export STUB_MERGED_PR_LIST
rm "${VIEWS_DIR}/main-1"
: >"$GH_LOG"
resumes "rerun after green CI" 1.2.4

finish "release resume of a merged pull request"
