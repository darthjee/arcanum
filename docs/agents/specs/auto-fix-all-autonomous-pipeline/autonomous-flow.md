# Autonomous flow

> To be refined by the "autonomous enhance/discuss semantics" enhancement sub-issue of #1014.

## Open questions

- Which topics/checklists within `enhance-issue` and `discuss-issue` get auto-resolved, and by what heuristic/criteria does Claude "pick the best option" for each one?
- What exactly counts as a "genuine blocker" worth writing back to the issue, versus something Claude should just decide on its own?
- The `auto-enhance-issue`/`auto-discuss-issue` wrapper shape (confirmed in #1014: new wrappers reusing the existing dialogue/topic logic, following the `auto-new-issue`/`auto-plan-issue`/`auto-fix-issue` convention) — the enhancement issue fills in the actual wrapper design.
- Resume-from-phase semantics once the issue-entity/state refactor (a separate epic) lands.
