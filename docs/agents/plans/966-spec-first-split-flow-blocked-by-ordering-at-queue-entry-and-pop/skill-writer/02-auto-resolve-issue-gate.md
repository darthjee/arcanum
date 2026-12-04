# Start gate in auto-resolve-issue

In `auto-resolve-issue/SKILL.md`, between Step 3 (Epic check) and Step 4 (spawn), add the same Blockers check, with the same open-PR skip and the same script call. On failure, print the message, then end with a `failed` closing report (`--summary "Issue #<id> blocked by #<b>; not started."` or `"could not verify blockers of #<id>; not started."`). No spawn, no ScheduleWakeup, no label change.

## Files to Change
- `auto-resolve-issue/SKILL.md` — gate step.
