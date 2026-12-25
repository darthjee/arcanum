#!/usr/bin/env bash
# Regression check for the release gate in .circleci/config.yml: the job lists
# of the `test` and `release` workflows must not drift apart. Standalone —
# following the convention set by scripts/test_generate_tags_table.sh: a plain
# bash script with a fail() helper, exit non-zero on failure. Runs in CI through
# scripts/run_shell_tests.sh (the `shell-tests` job). Run by hand:
#   bash scripts/test_circleci_release_gate.sh [<config.yml>]
#
# Asserts that:
#   1. every job of the `test` workflow, except coverage-final, is listed in
#      the `release` workflow;
#   2. each of them is in build-and-release's `requires`;
#   3. each of them calls drop-publish-credentials;
#   4. publish-image and publish-cli require build-and-release.
#
# There is no YAML parser here: the config is read line by line, relying on its
# two-space indentation. An empty job list fails, so a layout change cannot
# make the check pass vacuously.

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONFIG="${1:-${SCRIPT_DIR}/../.circleci/config.yml}"

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

[[ -f "$CONFIG" ]] || fail "config not found: $CONFIG"

# Flattens the config into one fact per line:
#   drop <job>                      the job calls drop-publish-credentials
#   job <workflow> <job>            the workflow lists the job
#   requires <workflow> <job> <dep> the job requires <dep> in that workflow
FACTS="$(awk '
  /^[ \t]*#/ { next }
  /^[^ \t]/ { section = $1; sub(/:$/, "", section); parent = ""; entry = ""; in_requires = 0; next }
  /^  [A-Za-z0-9_-]+:[ \t]*$/ { parent = $1; sub(/:$/, "", parent); entry = ""; in_requires = 0; next }
  section == "jobs" && /^      - drop-publish-credentials[ \t]*$/ { print "drop", parent; next }
  section != "workflows" { next }
  /^      - [A-Za-z0-9_-]+:?[ \t]*$/ {
    entry = $2; sub(/:$/, "", entry); in_requires = 0
    print "job", parent, entry
    next
  }
  /^          requires:/ {
    list = $0; sub(/^[^:]*:/, "", list); gsub(/[][,]/, " ", list)
    count = split(list, deps, " ")
    for (i = 1; i <= count; i++) print "requires", parent, entry, deps[i]
    in_requires = (count == 0)
    next
  }
  in_requires && /^            - / { print "requires", parent, entry, $2; next }
  { in_requires = 0 }
' "$CONFIG")" || fail "could not read $CONFIG"

has_fact() {
  grep -qxF -- "$1" <<<"$FACTS"
}

jobs_of() {
  awk -v workflow="$1" '$1 == "job" && $2 == workflow { print $3 }' <<<"$FACTS"
}

test_jobs="$(jobs_of test | grep -vxF coverage-final)"
[[ -n "$test_jobs" ]] || fail "parsed no jobs from the test workflow"
[[ -n "$(jobs_of release)" ]] || fail "parsed no jobs from the release workflow"

for job in $test_jobs; do
  has_fact "job release $job" ||
    fail "test job '$job' is not listed in the release workflow"
  has_fact "requires release build-and-release $job" ||
    fail "build-and-release does not require '$job'"
  has_fact "drop $job" ||
    fail "job '$job' does not call drop-publish-credentials"
done

for job in publish-image publish-cli; do
  has_fact "requires release $job build-and-release" ||
    fail "'$job' does not require build-and-release"
done

echo "OK: release gate covers $(wc -w <<<"$test_jobs" | tr -d ' ') check jobs"
