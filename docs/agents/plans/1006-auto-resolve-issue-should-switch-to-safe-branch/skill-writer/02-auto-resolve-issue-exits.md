# Release on auto-resolve-issue exits

In `auto-resolve-issue/SKILL.md`:

- **Step 4 (architect prompt)**: change `OUTCOME=merged` to `OUTCOME=merged RELEASED=<true|false>`.
- **Step 5, `OUTCOME=merged`**: read `RELEASED`. When it is `false`, the success summary becomes `"Issue #<id> resolved; PR merged; working tree release refused (uncommitted tracked changes)."`. No release here: the pipeline already did it.
- **Step 6 (closing report)**: before `finish_report.sh` on every non-success exit, run `../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"` (resolved relative to the skill folder). The non-success exits are:
  - `declined`: Stop after `closed`, `blocked` or `ci-stuck`;
  - `failed`: `spec-blocked`, and any other failed exit reached after the pipeline bootstrapped `issue-<id>`.

  If the release exits non-zero, do not force it, and append `"; working tree release refused (uncommitted tracked changes)"` to the summary. The `spec-blocked` summary must still **start** with the verbatim reason, because callers match on its prefix, so only append the note. State that the success exit does not release here, because the pipeline did.
- State explicitly that `OUTCOME=pending`, Retry and Reimplement are not exits and do not release.
- Optional: mention at Step 5's Stop branches that the PR stays open and the user can `git checkout issue-<id>` to continue manually.

## Files to Change

- `auto-resolve-issue/SKILL.md`: update the Step 4 prompt's merged outcome; handle `RELEASED=false` in Step 5 merged; add the release before the report on declined/failed exits in Step 6.
