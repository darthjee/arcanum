#!/usr/bin/env bash
# Tests the squash merge of scripts/release.sh: the confirmation, the checks
# repeated after it and every outcome of "gh pr merge". Uses a local bare origin
# and a stubbed gh. Standalone, run in CI through scripts/run_shell_tests.sh
# (the `shell-tests` job). Run by hand: bash scripts/test_release_merge.sh

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=scripts/release_test_fixture.sh
source "${SCRIPT_DIR}/release_test_fixture.sh"

export RELEASE_POLL_INTERVAL=0
export RELEASE_POLL_TIMEOUT=60

# not_merged <label> <exit code> <message>: main is untouched, the branch is
# kept and nothing is tagged.
not_merged() {
  assert_eq "$1: exit code" "$2" "$STATUS"
  assert_contains "$1: message" "$3" "$OUTPUT"
  assert_contains "$1: PR URL" "$PR" "$OUTPUT"
  assert_eq "$1: not merged" "" "$(merged_sha)"
  assert_eq "$1: not tagged" "" "$(tagged_sha 1.2.4)"
  assert_contains "$1: branch kept" release/1.2.4 "$(git -C "$ORIGIN" for-each-ref refs/heads)"
}

# Both prompts answered yes, in several spellings.
for answers in $'y\ny\n' $'yes\nYES\n' $'Y\nYes\n'; do
  green_fixture "yes-${RANDOM}${RANDOM}"
  INPUT="$answers" run_release --patch
  assert_eq "answers '${answers}': exit code" 0 "$STATUS"
  assert_eq "answers '${answers}': tagged the merge" "$(merged_sha)" "$(tagged_sha 1.2.4)"
done
assert_contains "merge prompt: version" "squash merge 1.2.4" "$OUTPUT"
assert_contains "merge prompt: head" "Head:         $(git -C "$ORIGIN" rev-parse release/1.2.4)" "$OUTPUT"
assert_contains "merge command" \
  "pr merge ${PR} -R darthjee/arcanum --squash --match-head-commit $(git -C "$ORIGIN" rev-parse release/1.2.4)" \
  "$(cat "$GH_LOG")"

# Anything else is no: another word, an empty line, the end of the input.
n=0
for answers in $'n\ny\n' $'yess\n' $' y\n' $'\ny\n' "y" ""; do
  n=$((n + 1))
  green_fixture "no-${n}"
  INPUT="$answers" run_release --patch
  not_merged "answer '${answers}'" 1 "the merge was not confirmed"
  assert_contains "answer '${answers}': by hand" "gh pr merge ${PR}" "$OUTPUT"
  assert_contains "answer '${answers}': start over" "gh pr close ${PR}" "$OUTPUT"
done

green_fixture yes-flag
run_release --patch --yes
assert_eq "--yes: exit code" 0 "$STATUS"
case "$OUTPUT" in
  *"[y/N]"*) fail "--yes still prompted" ;;
esac

# The third view is the one asked for after the confirmation.
new_fixture head-changed
script_views "$(view "$TEST_OK")" "$(view "$TEST_OK")" "$(view "$TEST_OK" MERGEABLE OPEN 0000000)"
run_release --patch --yes
not_merged "head changed" 5 "not the pushed"

new_fixture red-after-prompt
script_views "$(view "$TEST_OK")" "$(view "$TEST_OK")" "$(view "$TEST_FAILED")"
run_release --patch --yes
not_merged "red after the prompt" 3 "CI failed"

new_fixture conflict-after-prompt
script_views "$(view "$TEST_OK")" "$(view "$TEST_OK")" "$(view "$TEST_OK" CONFLICTING)"
run_release --patch --yes
not_merged "conflict after the prompt" 4 "conflicts"

new_fixture pending-after-prompt
script_views "$(view "$TEST_OK")" "$(view "$TEST_OK")" "$(view "$TEST_RUNNING")"
run_release --patch --yes
not_merged "pending after the prompt" 5 "not green and mergeable"

green_fixture main-moved
STUB_MOVE_MAIN_AT=3 run_release --patch --yes
not_merged "main moved" 5 "origin/main moved"
assert_contains "main moved: what to do" "gh pr close ${PR}" "$OUTPUT"
case "$OUTPUT" in
  *"gh pr merge"*) fail "main moved: still suggests merging by hand" ;;
esac

green_fixture merge-fails-open
STUB_MERGE=fail-before run_release --patch --yes
not_merged "merge fails, PR open" 5 "gh pr merge failed"
assert_contains "merge fails, PR open: by hand" "gh pr merge ${PR}" "$OUTPUT"

green_fixture merge-fails-merged
STUB_MERGE=fail-after run_release --patch --yes
assert_eq "merge fails, PR merged: exit code" 0 "$STATUS"
assert_eq "merge fails, PR merged: tagged" "$(merged_sha)" "$(tagged_sha 1.2.4)"

green_fixture merge-never-seen
STUB_MERGE=noop RELEASE_POLL_TIMEOUT=3 run_release --patch --yes
not_merged "merge never seen" 5 "without seeing the pull request merged"
assert_contains "merge never seen: advice" "Check whether the pull request was merged" "$OUTPUT"

green_fixture merged-other-head
STUB_MERGE_VIEW='{"state":"MERGED","headRefOid":"0000000","mergeCommit":{"oid":"x"}}' \
  run_release --patch --yes
assert_eq "merged with another head: exit code" 5 "$STATUS"
assert_contains "merged with another head: message" "merged with head 0000000" "$OUTPUT"
assert_eq "merged with another head: not tagged" "" "$(tagged_sha 1.2.4)"

green_fixture bad-merge-sha
STUB_MERGE_VIEW="{\"state\":\"MERGED\",\"headRefOid\":\"__HEAD__\",\"mergeCommit\":null}" \
  RELEASE_POLL_TIMEOUT=3 run_release --patch --yes
assert_eq "merged without a commit: exit code" 5 "$STATUS"
assert_contains "merged without a commit: message" "without seeing the pull request merged" "$OUTPUT"
assert_eq "merged without a commit: not tagged" "" "$(tagged_sha 1.2.4)"

finish "release merge"
