# Skill-writer Plan: Spec-first split flow: "blocked by" ordering at queue entry and pop

Main plan: [plan.md](plan.md)

## Shared contracts

Consumes `arcanum/_lib/issue_blockers.sh` and the start-gate rule from [plan.md](plan.md#shared-contracts). Consumes the new entry-check output of `queue.sh push`/`save` (refusal lines, then `Pushed:`/`Queue saved:` with only the written ids).

## Steps

- [01 — Start gate in auto-fix-all](skill-writer/01-auto-fix-all-gate.md)
- [02 — Start gate in auto-resolve-issue](skill-writer/02-auto-resolve-issue-gate.md)
- [03 — push-issue-to-queue and auto-fix-all entry prose](skill-writer/03-entry-prose.md)

## Notes

- After editing, run the skill-reviewer checks: the gate must be a single script call parsed by `SATISFIED=`/`STATUS=`, with no inline rule logic.
