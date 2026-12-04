# Skill-writer Plan: Spec-first split flow: spec consumption in discuss-issue, plan-issue and auto-plan-issue

Main plan: [plan.md](plan.md)

## Shared contracts

- You rely on `commit_plan.sh ... [--extra-path <path>]...` (scripter + node) to commit restored spec files with the plan.
- You produce and consume the `spec not ready:` / `spec scope divergence:` summary prefixes, `OUTCOME=spec-blocked REASON="<FINISH_SUMMARY>"` and the `SPEC_PROCEED=true` flag exactly as defined in [plan.md](plan.md#shared-contracts).
- Option logic stays in `spec_dialogue.sh`: skills only call `discuss-issue/steps/spec_dialogue.md` and act on the `CHOICE=` it hands back. `auto-plan-issue` calls `arcanum/_lib/spec_resolve.sh` (output: `STATE=`, `HUB=`, `PART=`…, and on `not_ready` `REASON=`, `SOURCE_LINE=`, `MISSING_PART=`…, `MESSAGE=`; `WARNING=` lines; exit 0 for every state, 1 on error) and never `spec_dialogue.sh`.

## Steps

- [01 — auto-plan-issue: resolve the spec](skill-writer/01-auto-plan-issue-resolve-spec.md)
- [02 — plan-issue: spec dialogue and restored files](skill-writer/02-plan-issue-spec-dialogue.md)
- [03 — discuss-issue: spec dialogue and planning handoff](skill-writer/03-discuss-issue-spec-dialogue.md)
- [04 — Plan templates record the spec](skill-writer/04-plan-templates-record-spec.md)
- [05 — Automation pass-on (spec-blocked)](skill-writer/05-automation-spec-blocked.md)
- [06 — Docs and manual acceptance check](skill-writer/06-docs-and-acceptance.md)

## CI Checks
- Repo markdown lint, if configured for skill files; run `skill-reviewer` on the changed SKILL.md/steps files (exit-4 fallback handled via the shared step; `auto-plan-issue` never reaches a prompt).

## Notes
- Every new script call threads `"$REPO_PATH"` explicitly.
- The spec wins on technical detail; when in doubt, read the linked spec part rather than inventing behaviour.
