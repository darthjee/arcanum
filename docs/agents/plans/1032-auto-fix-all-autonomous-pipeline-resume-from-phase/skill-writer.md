# Skill-writer Plan: Auto-fix-all autonomous pipeline: resume from phase

Main plan: [plan.md](plan.md)

## Shared contracts

- **Command:** `auto-fix-all-resume-step <repo_path> <id>`, native-only.
- **Shim:** `auto-fix-all/scripts/resume_step.sh <repo_path> <id>`.
- **Output:** one stdout line, `START=<enhance|discuss|plan|implement|monitor>`, exit 0.
- **Fallback:** if the phase query fails or returns an unknown value, a warning goes to stderr, stdout is `START=enhance`, exit 0. A usage error exits 1.
- **Phase source:** the Issue entity from #1056. The command never reads labels itself.
- `resume_step.sh` path from `run_stages.md`: `../scripts/resume_step.sh`.

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Start at the right stage
In `run_stages.md`, keep the in-progress skip, dirty-tree and reimplement sections as they are, in that order. After reimplement, run `resume_step.sh`. `enhance` runs enhance, discuss and the pipeline; `discuss` runs discuss and the pipeline; `plan`, `implement` and `monitor` run the pipeline only, still with `REFRESH_ISSUE=true`. Never read labels.
Relies on: [resume from phase](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#resume-from-phase)

### Step 2 — Resume blocking questions when both stages are skipped
For `plan`, `implement` and `monitor`, before spawning the pipeline: run `blocking_questions.sh read`; with `QUESTIONS` above 0, follow the same answer rules as Step 2 of `auto-enhance-issue/steps/run.md` (`Answer:` line, else a clear trusted comment via `trusted_comments.sh`) and run `blocking_questions.sh resume`. If any question is unanswered, or `resume` fails, go to the flag procedure with those entries, keeping `stage` and `pr`; `resume` has already removed the section, so the flag procedure's write restores it. Add that case to the table in `flag_needs_input.md`. Update the intro of `run_stages.md`, and in `SKILL.md` the description and Step 2 text that say every id runs all stages.
Relies on: [how re-queuing resumes](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#how-re-queuing-resumes)

## Files to Change
- `auto-fix-all/steps/run_stages.md` — phase query, stage selection, question resume.
- `auto-fix-all/steps/flag_needs_input.md` — unanswered questions carried from a resume.
- `auto-fix-all/SKILL.md` — description and Step 2 wording.


## Notes
- Have `skill-reviewer` check the changed files.
- The autonomous skills are not changed.
