# Skill-writer Plan: Spec revision stamp in plans and drift check

Main plan: [plan.md](plan.md)

## Shared contracts

The stamp line and stamp-mode output from [plan.md](plan.md#shared-contracts): run `arcanum/_lib/spec_drift.sh "$REPO_PATH" --stamp <hub path>`, take the `REVISION=` value, and write `` Spec revision: `<value>` `` on the line right after `Spec: [...](...)`.

## Implementation Steps

### Step 1 — Stamp the revision when recording the spec

In `auto-plan-issue/steps/write_plan.md`, section "Record the spec", extend the first bullet:
- Right after the `Spec:` line, add `` Spec revision: `<REVISION>` ``, where `<REVISION>` is the `REVISION=` value printed by `../arcanum/_lib/spec_drift.sh "$REPO_PATH" --stamp <hub path>` (resolved relative to the `auto-plan-issue` skill folder). Run it after any restore, so it hashes the files as they are on disk. Never compute or edit the hash by hand.
- If the stamp call exits 1, **fail with** `write plan` and its stderr. It cannot happen after a `ready` resolve unless the spec changed during the run.
- Replace the sentence "because `auto-fix-issue` does not call the resolver" with wording that stays true after #994: the plan carries the spec and the revision it was built from, so implementation can check that the spec has not changed.

In `plan-issue/steps/write_and_confirm.md`, "Record the spec in the plan", add `Spec revision:` to the list of exact lines the shared rule defines. It still points to `auto-plan-issue/steps/write_plan.md#record-the-spec` for the rule itself. Update any `<Spec lines>` placeholder description in that file if it lists the lines.

### Step 2 — Document the stamp and the command

In `docs/agents/architecture/spec-pipeline.md`, add a `## Plan stamp and drift check` section after `## Resolver` (before `## Spec dialogue`), covering:
- the revision definition and format (content hash, its input layout, why not a commit SHA)
- the `Spec revision:` line and where it sits (with `Spec:`, `## Context` or `plan.md`'s `## Overview`)
- `spec_drift.sh` usage in both modes, its output keys, the five `DRIFT` states with their precedence, and its error cases
- that the command only reports, and that `auto-fix-issue`'s use of it is defined by #994

## Files to Change
- `auto-plan-issue/steps/write_plan.md`: the stamp line in "Record the spec".
- `plan-issue/steps/write_and_confirm.md`: list the new line in "Record the spec in the plan".
- `docs/agents/architecture/spec-pipeline.md`: the new section.

## Notes
- The doc section is `architect`'s territory (`docs/agents/`). It is assigned here because it describes the plan-writing behaviour this agent edits. Keep it factual and aligned with the shared contracts in `plan.md`.
