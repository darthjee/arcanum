# Skill-Writer Plan: cleanup-branch should not discard uncommitted tracked changes with reset --hard

Main plan: [plan.md](plan.md)

## Shared contracts

This plan relies on the `cleanup-branch` contract in [plan.md](plan.md#shared-contracts). Callers branch only on the exit code: `0` means released to the safe branch with `issue-<id>` deleted; non-zero means refused or failed, with nothing deleted and the working tree untouched.

## Implementation Steps

### Step 1 — Merged paths: fold the release into cleanup-branch

In `auto-resolve-issue/steps/process_one_issue.md`:

- At the three merged sites (around lines 137, 198, 257), keep the `scripts/github.sh cleanup-branch "$REPO_PATH" <id>` call and keep "Then follow Release after merge".
- Rewrite the "Release after merge" section: it no longer runs `checkout_safe_branch.sh`. `cleanup-branch` already released to the safe branch.
  - **`cleanup-branch` exit 0**: `RELEASED=true`.
  - **Non-zero**: `RELEASED=false`. Typically it refused because tracked files are dirty; nothing was deleted. Don't retry, stash, discard or `checkout -f`.
- Keep the rule that the release is best-effort and never changes the outcome from `merged`, and keep the nested-runs sentence.

### Step 2 — Reimplement path: stop on a refusal

- `auto-resolve-issue/SKILL.md`, `OUTCOME=closed` → **Reimplement** (around line 97): if `cleanup-branch` exits non-zero, do **not** go back to Step 4, because the branch bootstrap would reuse the rejected `issue-<id>`. End with the closing report (Step 6) using `--status failed --summary "cleanup-branch refused for issue #<id> (uncommitted changes to tracked files?); Reimplement not started." --issue <id> --pr <n>`, and relay its stderr to the user.
- `auto-fix-all/SKILL.md`, `OUTCOME=closed` → **Reimplement** (around line 142): if `cleanup-branch` exits non-zero, do **not** go back to Step 2 and do **not** pop the id. Tell the user that `cleanup-branch` refused (relay its stderr), and stop the loop: no `ScheduleWakeup`, no handoff. A dirty tree would affect every later issue too.
- In both files, note that on exit 0 the working tree is already parked on the safe branch.

## Files to Change

- `auto-resolve-issue/steps/process_one_issue.md` — "Release after merge" derives `RELEASED` from `cleanup-branch`'s exit code; drop the separate `checkout_safe_branch.sh` call.
- `auto-resolve-issue/SKILL.md` — Reimplement path: stop with a `failed` report on non-zero.
- `auto-fix-all/SKILL.md` — Reimplement path: stop the loop without popping on non-zero.

## Notes

- After editing, the `skill-reviewer` agent checks the changed `.md` files. No new inline bash beyond the existing script calls, and no new `/dev/tty` interaction.
- Don't change the "Release before a skip" sections or the declined/failed releases; they are unaffected.
