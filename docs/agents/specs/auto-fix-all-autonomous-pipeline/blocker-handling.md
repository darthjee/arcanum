# Blocker handling

> To be refined by the "blocker flagging & resume mechanics" enhancement sub-issue of #1014.

## Open questions

- Where/how exactly a blocking question gets written onto the issue (comment vs. body section vs. a new label), including whether a new per-repo migration is needed to provision that label.
- How re-queuing an issue after the user answers resumes it.
- How this interacts with existing `auto-fix-all` queue mechanics (`push-issue-to-queue`, `finish_on_empty_queue`, the blocked-by dependency gate).
