#!/usr/bin/env bash
# Tests the tag of scripts/release.sh: the confirmation, the checks on the merge
# commit, tags that already exist, the push and the full green run. Uses a local
# bare origin and a stubbed gh. Standalone, run in CI through
# scripts/run_shell_tests.sh (the `shell-tests` job). Run by hand:
#   bash scripts/test_release_tags.sh

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=scripts/release_test_fixture.sh
source "${SCRIPT_DIR}/release_test_fixture.sh"

export RELEASE_POLL_INTERVAL=0
export RELEASE_POLL_TIMEOUT=60

# on_main_ci <name> <command...>: a green fixture running the commands once the
# release is merged, before it is tagged. They see $1 (the merge commit), WORK
# and ORIGIN.
on_main_ci() {
  local name="$1"
  shift
  green_fixture "$name"
  {
    echo '#!/usr/bin/env bash'
    echo 'set -e'
    printf 'WORK=%q\nORIGIN=%q\n' "$WORK" "$ORIGIN"
    echo 'git -C "$WORK" fetch --quiet origin'
    printf '%s\n' "$@"
  } >"${VIEWS_DIR}/on-graphql"
  chmod +x "${VIEWS_DIR}/on-graphql"
}

# refused <label> <message>: exit 1, with the commands to finish by hand.
refused() {
  assert_eq "$1: exit code" 1 "$STATUS"
  assert_contains "$1: message" "$2" "$OUTPUT"
  assert_manual_tag "$1"
}

# The full run: an annotated tag on the merge commit, and nothing else pushed,
# even with push.followTags and another reachable annotated tag.
on_main_ci full 'git -C "$WORK" config push.followTags true' \
  'git -C "$WORK" tag -a -m stray stray "$1"'
run_release --patch --yes
assert_eq "full run: exit code" 0 "$STATUS"
assert_eq "full run: annotated" tag "$(git -C "$ORIGIN" cat-file -t refs/tags/1.2.4)"
assert_eq "full run: tag message" 1.2.4 "$(git -C "$ORIGIN" tag -l --format='%(contents:subject)' 1.2.4)"
assert_eq "full run: tagged the merge" "$(merged_sha)" "$(tagged_sha 1.2.4)"
assert_eq "full run: merge is main" "$(merged_sha)" "$(git -C "$ORIGIN" rev-parse main)"
assert_eq "full run: origin's refs" \
  "refs/heads/main refs/heads/release/1.2.4 refs/tags/1.2.3 refs/tags/1.2.4" \
  "$(git -C "$ORIGIN" for-each-ref --format='%(refname)' | tr '\n' ' ' | sed 's/ $//')"
assert_contains "full run: commit" "Pushed the tag 1.2.4 on $(merged_sha)" "$OUTPUT"
assert_contains "full run: publishes" "release workflow now publishes" "$OUTPUT"
assert_eq "full run: back on main" main "$(git -C "$WORK" symbolic-ref --short HEAD)"

n=0
for answers in $'y\nn\n' $'y\n\n' $'y\n'; do
  n=$((n + 1))
  green_fixture "declined-${n}"
  INPUT="$answers" run_release --patch
  refused "tag answer '${answers}'" "the tag was not confirmed"
  assert_contains "tag prompt: publishes" "PUBLISHES" "$OUTPUT"
  assert_contains "tag prompt: commit" "Merge commit: $(merged_sha)" "$OUTPUT"
  assert_eq "tag answer '${answers}': no local tag" "" "$(git -C "$WORK" tag -l 1.2.4)"
  assert_eq "tag answer '${answers}': no remote tag" "" "$(tagged_sha 1.2.4)"
done

# Already on the merge commit: nothing to push, and no second prompt.
for kind in "-a -m 1.2.4" ""; do
  on_main_ci "remote-done-${kind:+annotated}" "git -C \"\$WORK\" tag ${kind} 1.2.4 \"\$1\"" \
    'git -C "$WORK" push --quiet origin refs/tags/1.2.4' 'git -C "$WORK" tag -d 1.2.4'
  INPUT=$'y\n' run_release --patch
  assert_eq "remote tag done '${kind}': exit code" 0 "$STATUS"
  assert_contains "remote tag done '${kind}': message" "already on origin" "$OUTPUT"
  assert_eq "remote tag done '${kind}': kept" "$(merged_sha)" "$(tagged_sha 1.2.4)"
done

for kind in "-a -m 1.2.4" ""; do
  on_main_ci "local-done-${kind:+annotated}" "git -C \"\$WORK\" tag ${kind} 1.2.4 \"\$1\""
  run_release --patch --yes
  assert_eq "local tag done '${kind}': exit code" 0 "$STATUS"
  assert_eq "local tag done '${kind}': pushed" "$(merged_sha)" "$(tagged_sha 1.2.4)"
done

# The other commit is only in origin, so the fetch cannot bring its tag along:
# the check of the remote tag is the one that has to see it.
for kind in "-a -m 1.2.4" ""; do
  on_main_ci "remote-other-${kind:+annotated}" \
    'export GIT_COMMITTER_NAME=T GIT_COMMITTER_EMAIL=t@example.com GIT_AUTHOR_NAME=T GIT_AUTHOR_EMAIL=t@example.com' \
    'other="$(git -C "$ORIGIN" commit-tree "$1^{tree}" -m other)"' \
    "git -C \"\$ORIGIN\" tag ${kind} 1.2.4 \"\$other\""
  run_release --patch --yes
  refused "remote tag elsewhere '${kind}'" "on origin is on"
  assert_eq "remote tag elsewhere '${kind}': not moved" other \
    "$(git -C "$ORIGIN" log -1 --format=%s refs/tags/1.2.4)"
done

on_main_ci local-other 'git -C "$WORK" tag -a -m 1.2.4 1.2.4 "$1~1"'
run_release --patch --yes
refused "local tag elsewhere" "the local tag 1.2.4 is on"
assert_eq "local tag elsewhere: nothing pushed" "" "$(tagged_sha 1.2.4)"

green_fixture rejected-push
cat >"${ORIGIN}/hooks/update" <<'HOOK'
#!/bin/sh
case "$1" in refs/tags/*) exit 1 ;; esac
HOOK
chmod +x "${ORIGIN}/hooks/update"
run_release --patch --yes
refused "rejected tag push" "could not push the tag"
assert_eq "rejected tag push: not on origin" "" "$(tagged_sha 1.2.4)"

green_fixture moved-during-merge
STUB_MERGE=main-moves run_release --patch --yes
refused "main moved during the merge" "main moved during the merge"
assert_eq "main moved during the merge: not tagged" "" "$(tagged_sha 1.2.4)"

finish "release tags"
