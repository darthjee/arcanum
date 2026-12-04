# Automation pass-on (spec-blocked)

Spec: automation fails explicitly on `not_ready`, records the reason and path, the item leaves the queue and the loop continues — no prompt, no retry counter, no requeue.

- `auto-resolve-issue/steps/process_one_issue.md` §3: when the nested plan block is `FINISH_STATUS=failed` and `FINISH_SUMMARY` starts with `spec not ready:` or `spec scope divergence:`, report `OUTCOME=spec-blocked REASON="<FINISH_SUMMARY>"`; other failures keep `OUTCOME=blocked`. Add it to the outcome list at the top of the file.
- `auto-fix-all/SKILL.md`: add the outcome to the agent prompt's list and a `### OUTCOME=spec-blocked REASON=<reason>` section: print the reason (with the path), `scripts/queue.sh pop "$REPO_PATH"`, go back to Step 2. No question to the user.
- `auto-resolve-issue/SKILL.md`: add the outcome to the prompt list and a section ending with a `failed` closing report carrying the reason; no question to the user.
- Leave the issue's tags as they are (no `fetched`→`working` swap happens, since the plan step failed before it).

## Files to Change
- `auto-resolve-issue/steps/process_one_issue.md`
- `auto-resolve-issue/SKILL.md`
- `auto-fix-all/SKILL.md`
