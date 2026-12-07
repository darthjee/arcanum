#!/usr/bin/env bash
# Regression check for scripts/generate_tags_table.sh's parsing/table logic.
# Standalone — following the convention set by
# arcanum/_lib/test_origin_resolution.sh: a plain bash script with a
# fail() helper, exit non-zero on failure, not wired into any skill's flow.
# Runs in CI via scripts/run_shell_tests.sh; by hand:
# bash scripts/test_generate_tags_table.sh
#
# Builds small fixture "repos" under a temp dir (each with its own
# scripts/generate_tags_table.sh copy, so the generator's self-locating
# SCRIPT_DIR/REPO_ROOT resolution naturally scopes it to the fixture,
# exactly like the real thing scopes to arcanum's own repo) and asserts:
#   1. A skill with "## Step N —" headings produces "N (<file>.md)".
#   2. A skill with no step headings (mirroring auto-rewrite-issue's shape)
#      produces "(<file>.md)" with no number.
#   3. A prose mention of a verb name with no script path and no args
#      (mirroring open_pr.md's Majora reference) is never matched.
#   4. An entry marked "ignored" in tag-mutations.review.json is excluded
#      from the generated table; an unclassified candidate still appears
#      (fail-open).
#   5. A github.sh mark-<x> call resolves its added/removed tags from
#      arcanum/_lib/github_issue_shell.sh's cmd_mark_<x> body, while a
#      non-github "<x>.sh mark-<y>" call (mirroring ledger.sh
#      mark-complete) renders "-" / "-" without a lookup.
#   6. A github.sh mark-<x> call with no matching cmd_mark_<x> function
#      makes the generator fail loudly (non-zero exit, error on stderr).
#   7. A script path that does not exist in the call site's own skill
#      folder resolves to another skill's folder when the same markdown
#      file carries a "Resolve `<token>` relative to the `<other-skill>`
#      skill folder" note (mirroring auto-resolve-issue's
#      process_one_issue.md calling auto-fix-all's scripts/github.sh).

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GENERATOR="${SCRIPT_DIR}/generate_tags_table.sh"

TMP_DIR=""
cleanup() {
  [[ -n "$TMP_DIR" && -d "$TMP_DIR" ]] && rm -rf "$TMP_DIR"
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

build_fixture_repo() {
  local repo="$1"
  mkdir -p "${repo}/scripts" "${repo}/docs/agents"
  cp "$GENERATOR" "${repo}/scripts/generate_tags_table.sh"
  chmod +x "${repo}/scripts/generate_tags_table.sh"
}

TMP_DIR="$(mktemp -d)"
REPO="${TMP_DIR}/fixture-repo"
build_fixture_repo "$REPO"

# --- Fixture 1: skill with "## Step N —" headings ---

mkdir -p "${REPO}/skill-with-steps/steps" "${REPO}/skill-with-steps/scripts"
touch "${REPO}/skill-with-steps/scripts/github.sh"

cat > "${REPO}/skill-with-steps/SKILL.md" <<'EOF'
---
name: skill-with-steps
description: fixture
---

## Step 1 — Do the thing

Read [steps/do_thing.md](steps/do_thing.md) and follow it.

## Step 2 — Something unrelated

Nothing to see here.
EOF

cat > "${REPO}/skill-with-steps/steps/do_thing.md" <<'EOF'
Do the thing.

```bash
scripts/github.sh add-tag "$REPO_PATH" <id> fetched
```
EOF

# --- Fixture 2: skill with no step headings (mirrors auto-rewrite-issue) ---

mkdir -p "${REPO}/skill-no-steps/steps" "${REPO}/skill-no-steps/scripts"
touch "${REPO}/skill-no-steps/scripts/github.sh"

cat > "${REPO}/skill-no-steps/SKILL.md" <<'EOF'
---
name: skill-no-steps
description: fixture
---

You are the coordinator. Delegate to the architect agent.

Spawn:

> Agent(subagent_type: "architect", prompt: "Read steps/run.md and follow it.")
EOF

cat > "${REPO}/skill-no-steps/steps/run.md" <<'EOF'
Drain the queue.

```bash
scripts/github.sh remove-tag "$REPO_PATH" <id> created
```
EOF

# --- Fixture 3: bare prose mention of a verb name, no script path/args ---

mkdir -p "${REPO}/skill-false-positive/steps"

cat > "${REPO}/skill-false-positive/SKILL.md" <<'EOF'
---
name: skill-false-positive
description: fixture
---

## Step 1 — Only step

Read [steps/only.md](steps/only.md) and follow it.
EOF

cat > "${REPO}/skill-false-positive/steps/only.md" <<'EOF'
This skill never replicates the metadata-file tracking used by an unrelated
system's `draft-pr`/`add-tag` (no equivalent state file here).
EOF

# --- Run 1: default mode, no review.json yet ---

OUTPUT_1="$("${REPO}/scripts/generate_tags_table.sh" 2>&1)" \
  || fail "generator exited non-zero on first run: ${OUTPUT_1}"

TABLE="${REPO}/docs/agents/tag-mutations.md"
[[ -f "$TABLE" ]] || fail "expected ${TABLE} to be written"

# Assertion 1: numbered step rendering.
grep -qF '1 (do_thing.md)' "$TABLE" \
  || fail "expected '1 (do_thing.md)' step rendering in table, got:\n$(cat "$TABLE")"

# Assertion 2: step-less rendering (no leading number).
grep -qF '| (run.md) |' "$TABLE" \
  || fail "expected '(run.md)' (no step number) rendering in table, got:\n$(cat "$TABLE")"

# Assertion 3: bare verb-name prose mention never matched.
grep -q 'skill-false-positive' "$TABLE" \
  && fail "expected no row for skill-false-positive (bare prose mention should never match), got:\n$(cat "$TABLE")"

echo "OK: numbered step, step-less step, and bare-prose-mention exclusion all render correctly"

# --- Run 2: mark the skill-with-steps candidate as "ignored" via review.json ---

REVIEW_JSON="${REPO}/docs/agents/tag-mutations.review.json"
cat > "$REVIEW_JSON" <<'EOF'
{
  "reviewed": [
    {
      "skill": "skill-with-steps",
      "step_file": "do_thing.md",
      "match": "scripts/github.sh add-tag \"$REPO_PATH\" <id> fetched",
      "status": "ignored",
      "reason": "test fixture — asserting exclusion"
    }
  ]
}
EOF

OUTPUT_2="$("${REPO}/scripts/generate_tags_table.sh" 2>&1)" \
  || fail "generator exited non-zero on second run: ${OUTPUT_2}"

grep -qF '1 (do_thing.md)' "$TABLE" \
  && fail "expected the 'ignored' candidate to be excluded from the table, got:\n$(cat "$TABLE")"

# The unclassified skill-no-steps candidate must still appear (fail-open).
grep -qF '| (run.md) |' "$TABLE" \
  || fail "expected the unclassified candidate to still appear (fail-open), got:\n$(cat "$TABLE")"

echo "OK: an 'ignored' review.json entry excludes its candidate; an unclassified candidate still appears (fail-open)"

# --- Fixture repo 2: mark-* lookup against github_issue_shell.sh ---

MARK_REPO="${TMP_DIR}/mark-fixture-repo"
build_fixture_repo "$MARK_REPO"
mkdir -p "${MARK_REPO}/arcanum/_lib" "${MARK_REPO}/skill-mark/steps" "${MARK_REPO}/skill-mark/scripts"
touch "${MARK_REPO}/skill-mark/scripts/github.sh" "${MARK_REPO}/skill-mark/scripts/ledger.sh"

cat > "${MARK_REPO}/arcanum/_lib/github_issue_shell.sh" <<'EOF'
cmd_mark_shiny() {
  tag_mutate_add_label "$id" "$repo_ref" shiny \
    || echo "Warning" >&2
  tag_mutate_remove_label "$id" "$repo_ref" dull \
    || echo "Warning" >&2
  tag_mutate_remove_label "$id" "$repo_ref" rusty \
    || echo "Warning" >&2
}
EOF

cat > "${MARK_REPO}/skill-mark/SKILL.md" <<'EOF'
---
name: skill-mark
description: fixture
---

## Step 1 — Polish

Read [steps/polish.md](steps/polish.md) and follow it.
EOF

cat > "${MARK_REPO}/skill-mark/steps/polish.md" <<'EOF'
```bash
scripts/github.sh mark-shiny "$REPO_PATH" <id>
scripts/ledger.sh mark-complete "$REPO_PATH" <version> <id>
```
EOF

OUTPUT_3="$("${MARK_REPO}/scripts/generate_tags_table.sh" 2>&1)" \
  || fail "generator exited non-zero on mark-* fixture: ${OUTPUT_3}"

MARK_TABLE="${MARK_REPO}/docs/agents/tag-mutations.md"

# Assertion 5: mark-<x> resolved from github_issue_shell.sh; a non-github
# mark-<y> renders "-" / "-". Literal backticks in the patterns, not
# shell expansions.
# shellcheck disable=SC2016
grep -qF '| `skill-mark/scripts/github.sh` | shiny | dull,rusty |' "$MARK_TABLE" \
  || fail "expected mark-shiny to resolve to 'shiny' / 'dull,rusty', got:\n$(cat "$MARK_TABLE")"
# shellcheck disable=SC2016
grep -qF '| `skill-mark/scripts/ledger.sh` | - | - |' "$MARK_TABLE" \
  || fail "expected ledger.sh mark-complete to render '-' / '-', got:\n$(cat "$MARK_TABLE")"

echo "OK: github.sh mark-* resolves from github_issue_shell.sh; non-github mark-* renders '-' / '-'"

# Assertion 6: a github.sh mark-<x> with no cmd_mark_<x> fails loudly.
# Literal fixture line, not a shell expansion
# shellcheck disable=SC2016
echo 'scripts/github.sh mark-missing "$REPO_PATH" <id>' >> "${MARK_REPO}/skill-mark/steps/polish.md"

if OUTPUT_4="$("${MARK_REPO}/scripts/generate_tags_table.sh" 2>&1)"; then
  fail "expected generator to fail on a mark-* verb with no cmd_mark_* function, got success: ${OUTPUT_4}"
fi
grep -qF "no cmd_mark_missing() function" <<< "$OUTPUT_4" \
  || fail "expected a 'no cmd_mark_missing() function' error, got: ${OUTPUT_4}"

echo "OK: a github.sh mark-* verb with no cmd_mark_* function fails loudly"

# --- Fixture repo 3: cross-skill resolution note ---

NOTE_REPO="${TMP_DIR}/note-fixture-repo"
build_fixture_repo "$NOTE_REPO"
mkdir -p "${NOTE_REPO}/skill-owner/scripts" "${NOTE_REPO}/skill-borrower/steps"
touch "${NOTE_REPO}/skill-owner/scripts/github.sh"

cat > "${NOTE_REPO}/skill-borrower/SKILL.md" <<'EOF'
---
name: skill-borrower
description: fixture
---

## Step 1 — Borrow

Read [steps/borrow.md](steps/borrow.md) and follow it.
EOF

cat > "${NOTE_REPO}/skill-borrower/steps/borrow.md" <<'EOF'
```bash
scripts/github.sh add-tag "$REPO_PATH" <id> borrowed
```

> Resolve `scripts/github.sh` relative to the `skill-owner` skill folder.
EOF

OUTPUT_5="$("${NOTE_REPO}/scripts/generate_tags_table.sh" 2>&1)" \
  || fail "generator exited non-zero on resolution-note fixture: ${OUTPUT_5}"

NOTE_TABLE="${NOTE_REPO}/docs/agents/tag-mutations.md"

# Assertion 7: entrypoint resolved via the note to the owning skill.
# Literal backticks in the patterns, not shell expansions.
# shellcheck disable=SC2016
grep -qF '| `skill-owner/scripts/github.sh` | borrowed |' "$NOTE_TABLE" \
  || fail "expected the resolution note to resolve to skill-owner/scripts/github.sh, got:\n$(cat "$NOTE_TABLE")"
# shellcheck disable=SC2016
grep -qF '`skill-borrower/scripts/github.sh`' "$NOTE_TABLE" \
  && fail "expected no skill-borrower/scripts/github.sh fallback guess, got:\n$(cat "$NOTE_TABLE")"

echo "OK: a 'Resolve ... relative to the <skill> skill folder' note resolves the entrypoint to that skill"

echo "PASS: scripts/generate_tags_table.sh's parsing/table/review-json logic behaves as expected"
exit 0
