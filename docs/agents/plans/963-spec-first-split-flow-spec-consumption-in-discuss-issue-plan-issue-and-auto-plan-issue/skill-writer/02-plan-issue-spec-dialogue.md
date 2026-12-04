# plan-issue: spec dialogue and restored files

In `plan-issue/steps/file_definition.md`, right after reading `ISSUE_FILE` (on both the new-plan and the `PLAN_EXISTS=true` paths), follow `../discuss-issue/steps/spec_dialogue.md` with `--context plan`, before `identify_project_folder.md`.

Act on what the shared step hands back:
- `ready` (directly, or after `restore`/`fix`/`repoint`/`add_pointer`): read the hub, then each part, before identifying folders or asking anything. Relay `WARNING=` lines.
- `none`: continue unchanged.
- `proceed`: continue without the spec; write nothing anywhere.
- `abort` (incl. dismissal / exit 130): release the tree and end with a `declined` report naming the spec path; no next-step offer.
- `write`: release the tree and end with a `declined` report whose summary gives the exact `PATH=`, telling the user to write and commit the spec there and re-run `/plan-issue <id>`. The skill never writes the spec.
- exit 1: **fail with** `spec dialogue`.

Precedence: in "Discuss the issue with the user" (`write_and_confirm.md`), raise any scope divergence between spec and issue as a question before writing the plan; the spec wins on detail silently.

Restored files: remember every `RESTORED=<path>`. In "Commit and publish the plan" step 3, pass each as `--extra-path <path>` to `commit_plan.sh`. Also run that commit when `PLAN_DIR` is clean but restored paths are untracked (so they are not dropped).

## Files to Change
- `plan-issue/steps/file_definition.md` — the dialogue call and the outcomes.
- `plan-issue/steps/write_and_confirm.md` — scope-divergence question, `--extra-path`, the `declined` summaries for `write`/`abort`.
