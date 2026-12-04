# discuss-issue: spec dialogue and planning handoff

In `discuss-issue/steps/discuss_and_save.md`, between "1. Get the starting content" and "2. Initial evaluation", follow [spec_dialogue.md](../../../../../discuss-issue/steps/spec_dialogue.md) with `--context discuss`.

- `ready`: read hub then parts before evaluating; relay `WARNING=` lines. Raise a scope divergence as a clarifying question in step 4.
- `none`: unchanged.
- `proceed`: continue; remember it for this session (see below).
- `abort` / dismissal: take the existing "Abandoning the refinement (declined)" exit, with a summary naming the spec path.
- `write`: same declined exit, summary giving the exact `PATH=` and asking the user to write and commit the spec, then re-run.
- exit 1: **fail with** `spec dialogue`.

Planning handoff (step 8):
- Plan-it path: when the user chose `proceed`, read `auto-plan-issue/steps/run.md` with `NESTED=true` **and** `SPEC_PROCEED=true`. When files were restored, the nested plan commit must carry them: pass the `RESTORED=` paths into the nested run so its Step 5 calls `commit_plan.sh ... --extra-path <p>` (document this as an optional `RESTORED_PATHS` input of `run.md`, alongside `SPEC_PROCEED`).
- `CLEAR=true` hand-off path: after a `proceed`, ignore `CLEAR=true` and take the plan-it path instead, with a one-line notice that "proceed without the spec" cannot survive a context clear.
- Push-only path: if files were restored, say in the closing report summary that they are uncommitted and must be committed by the user.

Update `spec_dialogue.md`'s intro if it still describes the callers as future.

## Files to Change
- `discuss-issue/steps/discuss_and_save.md` — dialogue call, outcomes, `SPEC_PROCEED`/`RESTORED_PATHS` on the nested run, `CLEAR` override.
- `auto-plan-issue/steps/run.md` — accept `RESTORED_PATHS` and pass them to `commit_plan.sh` in Step 5.
- `discuss-issue/steps/spec_dialogue.md` — caller wording, if needed.
