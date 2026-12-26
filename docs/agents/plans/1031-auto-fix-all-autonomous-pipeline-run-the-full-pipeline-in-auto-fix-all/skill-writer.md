# skill-writer Plan: Auto-fix-all autonomous pipeline: run the full pipeline in auto-fix-all

Main plan: [plan.md](plan.md)

## Context
`auto-fix-all` starts at planning and asks the user on a closed PR, a blocked dispatch and stuck CI. The autonomous enhance and discuss skills, the section writer, the label and queue handling are already merged.

Spec: [Spec: Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Steps

- [01 — Refresh input in the per-issue pipeline](skill-writer/01-refresh-issue-input.md)
- [02 — Stage orchestration](skill-writer/02-stage-orchestration.md)
- [03 — Flag instead of asking](skill-writer/03-flag-needs-input.md)
- [04 — Docs](skill-writer/04-docs.md)

## Notes
- `/auto-resolve-issue` must behave exactly as before.
- No new script, config key, migration or unit test: the change is markdown over existing, tested scripts.
- Keep `SKILL.md` short: new procedures live in `auto-fix-all/steps/`.
- Run `skill-reviewer` on the result.
