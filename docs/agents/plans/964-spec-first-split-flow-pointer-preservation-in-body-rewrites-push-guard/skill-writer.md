# Skill-writer Plan: Spec-first split flow: pointer preservation in body rewrites (push guard)

Main plan: [plan.md](plan.md)

## Shared contracts

Relies on `arcanum/_lib/issue_body_push.sh <repo_path> <id> <body_file> [--title <title>] [--allow-pointer-change]` and its output (`Updated issue ...`, `POINTER=...`, `WARNING=...` lines on stdout; non-zero exit with nothing pushed on a refusal or failure), as defined in [plan.md](plan.md#shared-contracts). No skill passes `--allow-pointer-change` in this issue.

## Implementation Steps

### Step 1 — Switch every covered push path to the guard
Replace the body push in each covered step with the shim, resolved relative to the step file (`../../arcanum/_lib/issue_body_push.sh` from a `steps/` folder), keeping each step's existing "fail with" handling for a non-zero exit (a refusal or a failed fetch is now one of those failures), and add one sentence: relay any `WARNING=` lines to the user (interactive skills) or log them (`auto-*` skills).

- `discuss-issue/steps/discuss_and_save.md`, "Push to GitHub": `issue_body_push.sh "$REPO_PATH" <id> <issue_file_path> --title "<Title>"`; update the explanatory note (no longer `github.sh update`).
- `enhance-issue/steps/publish.md`, step 1: same shape.
- `auto-new-issue/steps/commit_and_sync.md`, "Sync to GitHub": same shape, from the skill root path convention that file uses.
- `arcanum-split-issue/steps/discuss.md`, step 3 (parent republish): same shape.
- `auto-rewrite-issue/steps/run.md`, step 3: replace `gh issue edit <id> --body-file <tmpfile>` with `issue_body_push.sh "$REPO_PATH" <id> <tmpfile>` (no `--title`); drop the "one-off, call gh directly" note; keep the "log and move on, do not remove the tag" failure rule.

Then add the keep-the-pointer instruction where each skill drafts a body:

- `discuss-issue/steps/discuss_and_save.md` step 2 (and/or `issue_template.md`): when the fetched content has a `**Spec hub:**` line, keep it verbatim as the first line of the `<description_section>` argument, before `## Description`, so it lands on the first line after the H1.
- `enhance-issue/steps/dialogue.md` step 4, `auto-rewrite-issue/steps/run.md` step 2, and `auto-new-issue`'s drafting step: keep any `**Spec hub:**` line verbatim at the top of the body.
- One sentence in each: the push guard re-inserts a dropped pointer, but keeping it is expected.

### Step 2 — Amend the spec's coverage list
In `docs/agents/specs/spec-first-split-flow/guard.md` "Covered skills", add `arcanum-split-issue`'s parent republish (`discuss.md` step 3, a rewrite of the parent body) as covered, and narrow the "Not covered" bullet to the creation paths (sub-issues, `arcanum-create-issue`). Check `testing.md` / `acceptance.md` for a duplicate list of covered skills and align it.

## Files to Change
- `discuss-issue/steps/discuss_and_save.md` (and `discuss-issue/steps/issue_template.md` if the instruction fits there better)
- `enhance-issue/steps/publish.md`, `enhance-issue/steps/dialogue.md`
- `auto-new-issue/steps/commit_and_sync.md` and its drafting step file
- `arcanum-split-issue/steps/discuss.md`
- `auto-rewrite-issue/steps/run.md`
- `docs/agents/specs/spec-first-split-flow/guard.md` (plus any duplicate coverage list)

## Notes
- The changed skill files must pass the skill-reviewer (no inline deterministic logic: the shim call is a single command).
- `POINTER=changed` exists but is unreachable from these skills, since none passes the override.
