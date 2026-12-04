# Start gate in auto-fix-all

In `auto-fix-all/SKILL.md` Step 2, right after the Epic check and before the `Agent(architect, …)` spawn, add a "Blockers check":

- Skip it when the issue already has an open PR (`scripts/github.sh pr-number` + `pr-state` is `OPEN`).
- Otherwise run `../arcanum/_lib/issue_blockers.sh "$REPO_PATH" <id>`:
  - `STATUS=failed` / exit 1 → print `Failed #<id>: could not verify blockers of #<id>`;
  - any `SATISFIED=no` → print `Failed #<id>: blocked by #<b>`.
- In both failure cases: `scripts/queue.sh pop "$REPO_PATH"`, no question, no label change, back to Step 2. Step 4's summary lists the id as `failed (blocked by #<b>)` / `failed (could not verify blockers)`.

Document that there is no retry or requeue and no cascade, and that the check is not governed by `blocked_policy`.

## Files to Change
- `auto-fix-all/SKILL.md` — gate step and summary wording.
