#!/usr/bin/env bash
# Tests scripts/release.sh up to the release branch: every precondition leaves
# the repository unchanged, the dry run, the failures before the push and the
# --patch / --minor / --major computation. Uses a local bare origin and a
# stubbed gh. Standalone, run in CI through scripts/run_shell_tests.sh (the
# `shell-tests` job). Run by hand: bash scripts/test_release_preflight.sh

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=scripts/release_test_fixture.sh
source "${SCRIPT_DIR}/release_test_fixture.sh"

# refused <label> <expected message> <args...>: exit 1 with the message, and
# nothing changed.
refused() {
  local label="$1" message="$2" before
  shift 2
  before="$(snapshot)"
  run_release "$@"
  assert_eq "${label}: exit code" 1 "$STATUS"
  assert_contains "${label}: message" "$message" "$OUTPUT"
  assert_eq "${label}: repository unchanged" "$before" "$(snapshot)"
}

new_fixture arguments
run_release
assert_eq "no argument: exit code" 2 "$STATUS"
assert_contains "no argument: usage" "Usage:" "$OUTPUT"
run_release --patch --nope
assert_eq "unknown flag: exit code" 2 "$STATUS"
run_release --help
assert_eq "--help: exit code" 0 "$STATUS"
assert_eq "bad arguments never reach gh" "" "$(cat "$GH_LOG")"

new_fixture untracked
touch "${WORK}/new-file"
refused "untracked file" "tree is not clean" --patch

new_fixture modified
echo "9.9.9" >"${WORK}/arcanum.version"
refused "modified file" "tree is not clean" --patch

new_fixture tools
mkdir "${TMP_DIR}/tools/bin"
for tool in dirname git gh jq find grep sed awk mktemp; do
  ln -s "$(command -v "$tool")" "${TMP_DIR}/tools/bin/${tool}"
done
before="$(snapshot)"
PATH="${TMP_DIR}/tools/bin" run_release --patch
assert_eq "missing tool: exit code" 1 "$STATUS"
assert_contains "missing tool: message" "required tool(s) not found: tac" "$OUTPUT"
assert_eq "missing tool: repository unchanged" "$before" "$(snapshot)"

new_fixture auth
STUB_AUTH_STATUS=1 refused "gh not authenticated" "gh auth login" --patch

new_fixture fetch
git -C "$WORK" remote set-url origin "${TMP_DIR}/missing.git"
run_release --patch
assert_eq "failing fetch: exit code" 1 "$STATUS"
assert_contains "failing fetch: message" "could not fetch" "$OUTPUT"

new_fixture untagged
git -C "$ORIGIN" tag -d 1.2.3 >/dev/null
refused "current version untagged" "Tag it first" --patch

new_fixture released
git -C "$WORK" tag -f 1.2.3 HEAD >/dev/null 2>&1
git -C "$WORK" push --quiet -f origin 1.2.3
refused "no commits since the tag" "nothing to release" --patch

new_fixture versions
refused "same version" "not greater" 1.2.3
refused "lower version" "not greater" 1.1.9
git -C "$WORK" push --quiet origin HEAD:refs/tags/2.0.0
refused "target tag exists" "tag 2.0.0 already exists" 2.0.0

new_fixture local-branch
git -C "$WORK" branch release/1.2.4
refused "local release branch" "local branch release/1.2.4 already exists" --patch

new_fixture remote-branch
git -C "$WORK" push --quiet origin main:release/1.2.4
refused "remote release branch" "release/1.2.4 already exists on origin" --patch

new_fixture open-pr
STUB_PR_LIST='[{"headRefName":"release/3.0.0","isCrossRepository":false,"url":"https://github.com/darthjee/arcanum/pull/7","baseRefName":"main","headRefOid":"0000000"}]' \
  refused "open release PR" "https://github.com/darthjee/arcanum/pull/7" --patch
assert_contains "gh gets the repository" "pr list -R darthjee/arcanum" "$(cat "$GH_LOG")"
STUB_PR_LIST_STATUS=1 refused "failing PR query" "could not list" --patch
STUB_PR_LIST='{}' refused "unexpected PR query answer" "could not read" --patch

new_fixture ignored-prs
STUB_PR_LIST='[{"headRefName":"release/3.0.0","isCrossRepository":true,"url":"u","baseRefName":"main","headRefOid":"0000000"},{"headRefName":"release/v3","isCrossRepository":false,"url":"u","baseRefName":"main","headRefOid":"0000000"}]' \
  run_release --patch --dry-run
assert_eq "fork and non-release PRs are ignored" 0 "$STATUS"

new_fixture dry-run
git -C "$WORK" switch --quiet -c other
echo "7.0.0" >"${WORK}/arcanum.version"
git -C "$WORK" commit --quiet -am "Local version"
origin_before="$(git -C "$ORIGIN" for-each-ref)"
run_release --patch --dry-run
assert_eq "dry run: exit code" 0 "$STATUS"
assert_eq "dry run: back on the starting branch" other "$(git -C "$WORK" symbolic-ref --short HEAD)"
assert_eq "dry run: version from origin/main" 1.2.4 "$(git -C "$WORK" show release/1.2.4:arcanum.version)"
assert_eq "dry run: commit message" "Bump version to 1.2.4" "$(git -C "$WORK" log -1 --format=%s release/1.2.4)"
assert_eq "dry run: based on origin/main" "$(git -C "$WORK" rev-parse origin/main)" \
  "$(git -C "$WORK" rev-parse release/1.2.4^)"
assert_eq "dry run: no upstream" "" "$(git -C "$WORK" config branch.release/1.2.4.merge)"
assert_eq "dry run: nothing pushed" "$origin_before" "$(git -C "$ORIGIN" for-each-ref)"
assert_contains "dry run: how to delete" "git branch -D release/1.2.4" "$OUTPUT"
case "$(cat "$GH_LOG")" in
  *"pr create"*) fail "dry run opened a PR" ;;
esac

new_fixture detached
git -C "$WORK" switch --quiet --detach HEAD~1
start="$(git -C "$WORK" rev-parse HEAD)"
run_release --minor --dry-run
assert_eq "minor: exit code" 0 "$STATUS"
assert_eq "minor: version" 1.3.0 "$(git -C "$WORK" show release/1.3.0:arcanum.version)"
assert_eq "detached start restored" "$start" "$(git -C "$WORK" rev-parse HEAD)"
assert_eq "still detached" "" "$(git -C "$WORK" symbolic-ref --quiet HEAD)"

new_fixture major
run_release --major --dry-run
assert_eq "major: exit code" 0 "$STATUS"
assert_eq "major: version" 2.0.0 "$(git -C "$WORK" show release/2.0.0:arcanum.version)"

new_fixture failing-bump
STUB_BUMP=fail run_release --patch
assert_eq "failing bump: exit code" 1 "$STATUS"
assert_contains "failing bump: reason" "the version bump failed" "$OUTPUT"
assert_contains "failing bump: branch" "current branch is release/1.2.4" "$OUTPUT"
assert_eq "failing bump: left as is" release/1.2.4 "$(git -C "$WORK" symbolic-ref --short HEAD)"
assert_eq "failing bump: nothing pushed" "" "$(git -C "$ORIGIN" for-each-ref refs/heads/release)"

new_fixture empty-bump
STUB_BUMP=noop run_release --patch
assert_eq "empty bump: exit code" 1 "$STATUS"
assert_contains "empty bump: reason" "nothing to release" "$OUTPUT"
assert_eq "empty bump: nothing pushed" "" "$(git -C "$ORIGIN" for-each-ref refs/heads/release)"

finish "release preflight and branch"
