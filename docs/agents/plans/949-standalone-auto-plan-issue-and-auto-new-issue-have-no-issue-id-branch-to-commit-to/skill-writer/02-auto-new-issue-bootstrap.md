# Bootstrap the branch and release in auto-new-issue

**Numeric id known up front** (`resolve_id_and_file.sh` printed a numeric `ID` and `STATUS` is `new` or `existing`): in `auto-new-issue/steps/run.md` Step 1, run `../auto-fix-all/scripts/checkout_from_main.sh "$REPO_PATH" <ID>`, then **re-run** `resolve_id_and_file.sh` and use its fresh output. A file that so far exists only on `issue-<id>` then correctly yields `STATUS=existing`. Read the id from the script's `ID=` output instead of parsing the skill args in markdown.

**`STATUS=missing_id`**: in `auto-new-issue/steps/commit_and_sync.md`, after "Mint the GitHub issue if needed" succeeds and **before** "Commit", run `checkout_from_main.sh` with the newly minted `ID`. If it fails, **fail with** `checkout_from_main.sh` with `--issue <ID>`, and say that the GitHub issue already holds the canonical body and that the local file stays on disk (untracked files survive the checkout).

Both call sites:
- Run on every run, nested or not (idempotent, as in `auto-fix-issue`).
- **`STATUS=conflict`**: same handling as `plan-issue/steps/write_and_confirm.md` step 1. If unresolved, **fail with** `checkout_from_main.sh (merge conflict)`.
- A non-zero exit → **fail with** `checkout_from_main.sh`.

**Release:** on a top-level run (no `NESTED=true`), every exit after the checkout ends with `../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"` before its closing report. That covers the success report, the `STATUS=existing` exit, and the failed exits that happen after the checkout. Nested runs never release, because the caller owns the branch. Document this once under "Closing report" in `commit_and_sync.md` (next to "Nested runs") and reference it from the exits in `run.md`, so it is not repeated at every exit.

## Files to Change
- `auto-new-issue/steps/run.md` — Step 1: checkout + re-resolve when a numeric id is known; `STATUS=existing` exit releases on top-level runs.
- `auto-new-issue/steps/commit_and_sync.md` — checkout after minting; top-level release rule in "Closing report"/"Failed exits"; success path releases before the report.
