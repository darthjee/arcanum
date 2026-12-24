# Create the two spec parts

Create both part files in the same directory as the hub, as stubs the two enhancement sub-issues (#1016, #1017) will refine. Each stub names its scope precisely enough that the enhancement issue knows exactly what to fill in, without pre-deciding the actual design answers.

`docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md`:

```markdown
# Autonomous flow

> To be refined by the "autonomous enhance/discuss semantics" enhancement sub-issue of #1014.

## Open questions

- Which topics/checklists within `enhance-issue` and `discuss-issue` get auto-resolved, and by what heuristic/criteria does Claude "pick the best option" for each one?
- What exactly counts as a "genuine blocker" worth writing back to the issue, versus something Claude should just decide on its own?
- The `auto-enhance-issue`/`auto-discuss-issue` wrapper shape (confirmed in #1014: new wrappers reusing the existing dialogue/topic logic, following the `auto-new-issue`/`auto-plan-issue`/`auto-fix-issue` convention) — the enhancement issue fills in the actual wrapper design.
- Resume-from-phase semantics once the issue-entity/state refactor (a separate epic) lands.
```

`docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md`:

```markdown
# Blocker handling

> To be refined by the "blocker flagging & resume mechanics" enhancement sub-issue of #1014.

## Open questions

- Where/how exactly a blocking question gets written onto the issue (comment vs. body section vs. a new label), including whether a new per-repo migration is needed to provision that label.
- How re-queuing an issue after the user answers resumes it.
- How this interacts with existing `auto-fix-all` queue mechanics (`push-issue-to-queue`, `finish_on_empty_queue`, the blocked-by dependency gate).
```

## Files to Change

- `docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md` — new stub part, listing its open questions for the enhancement sub-issue to resolve.
- `docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md` — new stub part, listing its open questions for the enhancement sub-issue to resolve.
