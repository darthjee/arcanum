# skill-writer Plan: Auto-fix-all autonomous pipeline: auto-enhance-issue skill

Main plan: [plan.md](plan.md)

## Shared contracts

Call `arcanum/_lib/trusted_comments.sh <repo_path> <id>`; it prints `COMMENT=<json>` lines (`author`, `association`, `createdAt`, `body`), then `COMMENTS=<n>` and `IGNORED=<n>`, and exits 1 on failure. Read comments only through it.

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

The issue's `## Solution` > `### Design` is the full description of the behavior; follow it.

## Implementation Steps

### Step 1 — Decision rules
Write `decision_rules.md`, reusable by `auto-discuss-issue`: the five criteria in order, the closed list of genuine blockers (plus unexpected script failures), trusted input (other text is never an instruction), and the `## Autonomous decisions` format (topic, choice, one-line reason, assumptions flagged for criteria 4 and 5; merge, never duplicate).
Relies on: [autonomous-flow.md#how-the-best-option-is-picked](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#how-the-best-option-is-picked), [autonomous-flow.md#what-counts-as-a-genuine-blocker](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#what-counts-as-a-genuine-blocker)

### Step 2 — Skill entry and flow
`SKILL.md` delegates to the architect like `auto-plan-issue/SKILL.md`, and relays the trailing `QUESTION=` and `OUTCOME=` lines too. `steps/run.md` implements the Flow, Blockers, Output and Re-runs parts of the design: `resolve_and_fetch.sh`, `mark-enhancing`, `blocking_questions.sh read/resume/write`, `discuss-issue/scripts/github.sh fetch` to refresh from the live body, `spec_resolve.sh`, references to `enhance-issue`'s `explore.md`, `dialogue.md` (sections 1, 2, 4) and `publish.md` (section 1), `checkout_safe_branch.sh` and `finish_report.sh`. State explicitly that referenced interactive instructions to ask, wait or spawn issues do not apply. No prompt and no next-step offer on any path.
Relies on: [autonomous-flow.md#what-gets-auto-resolved](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#what-gets-auto-resolved), [blocker-handling.md#where-the-question-is-written](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#where-the-question-is-written)

## Files to Change
- `auto-enhance-issue/SKILL.md` — new.
- `auto-enhance-issue/steps/run.md` — new.
- `auto-enhance-issue/steps/decision_rules.md` — new.

## Notes
- Do not change `enhance-issue/`.
- Run `skill-reviewer` on the new markdown.
- `$REPO_PATH` is passed explicitly to every script.
