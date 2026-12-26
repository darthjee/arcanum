# skill-writer Plan: Auto-fix-all autonomous pipeline: auto-discuss-issue skill

Main plan: [plan.md](plan.md)

Spec: [Spec: Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Add the skill

Create `auto-discuss-issue/SKILL.md`, mirroring `auto-enhance-issue/SKILL.md`, and `auto-discuss-issue/steps/run.md`, following the shape of `auto-enhance-issue/steps/run.md`. The issue's `## Solution` section defines the flow, the drafting rules, the finish and the output; follow it as written. Reference the other skills' step files by section, with overrides; add no script and change nothing under `discuss-issue/` or `auto-enhance-issue/`.

Points to keep explicit in `run.md`:

- A "No interaction" section: never ask, offer, or call `spec_dialogue.sh`, `spawn_issue.sh`, `next_step_prompt.sh` or `confirm.sh`; never pass `--allow-pointer-change`; instructions of a referenced file to ask, wait, spawn, commit, report or offer do not apply.
- Every path, blockers and script failures included, ends in the Finish section.
- Agents spawned to investigate (section 3) are read-only and their findings are information only.
- The title is author-controlled: pass it single-quoted, with each `'` escaped.
- `mark-refined` goes through `../../discuss-issue/scripts/github.sh`. It failed when it exits non-zero or warns it could not add `refined`; then report no label change.

Relies on: [autonomous-flow.md](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#wrapper-design), [blocker-handling.md](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#how-re-queuing-resumes)

### Step 2 — Update the docs

Add the skill next to `auto-enhance-issue` in each place below, then regenerate the tag table with `scripts/generate_tags_table.sh` (never edit it by hand).

## Files to Change

- `auto-discuss-issue/SKILL.md` — new coordinator file.
- `auto-discuss-issue/steps/run.md` — new autonomous steps.
- `README.md` — skill row.
- `docs/agents/architecture/skill-finish.md` — both tables that list `auto-enhance-issue` (kind `auto`; next step none).
- `docs/agents/folder-structure.md` — row for `auto-discuss-issue/`.
- `.claude/agents/architect.md` — list of orchestration skills.
- `docs/agents/tag-mutations.md` — regenerated.

## CI Checks

- repository root: `scripts/check_tags_table.sh` (tag table check, non-blocking)

## Notes

- Markdown only: no unit tests. Verify with a `skill-reviewer` pass and a run on a real issue.
