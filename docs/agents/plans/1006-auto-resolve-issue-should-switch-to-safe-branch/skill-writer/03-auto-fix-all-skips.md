# Release on auto-fix-all merges and skips

In `auto-fix-all/SKILL.md`:

- **Step 2 (architect prompt)**: change `OUTCOME=merged` to `OUTCOME=merged RELEASED=<true|false>`.
- **Step 3, `OUTCOME=merged`**: the pipeline has already released. Remember `RELEASED=false` for the id, so Step 4's summary can say "merged (working tree release refused)".
- **Step 3, Skip branches** of `closed`, `blocked` and `ci-stuck`, and the **`spec-blocked`** path: run `../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"` (resolved relative to the `auto-fix-all` skill folder) **before** `scripts/queue.sh pop`. Best-effort: on a non-zero exit, do not force it; remember the refusal for that id's Step 4 summary line and continue.
- Reimplement, Retry and `pending` do not release (state this once).
- **Step 4**: summary lines may carry "(working tree release refused)" for ids where it happened.

## Files to Change

- `auto-fix-all/SKILL.md`: update the Step 2 prompt's merged outcome; release before `queue.sh pop` on the three Skip branches and `spec-blocked`; add the refused-release note to Step 4.
