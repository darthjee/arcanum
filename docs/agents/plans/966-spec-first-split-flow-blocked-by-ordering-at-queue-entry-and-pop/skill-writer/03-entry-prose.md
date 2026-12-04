# push-issue-to-queue and auto-fix-all entry prose

- `push-issue-to-queue/SKILL.md`: keep the Epic filter and the single `queue.sh push`. Document that the push itself now checks blockers per `auto-fix-all.queue.blocked_policy`, that refusal/warning lines are relayed verbatim, and that refused ids are not queued (exit stays 0).
- `auto-fix-all/SKILL.md` Step 1 (`queue.sh save`): document the same entry check, and that the relayed lines name refused ids.

## Files to Change
- `push-issue-to-queue/SKILL.md` — entry-check documentation.
- `auto-fix-all/SKILL.md` — Step 1 note.
