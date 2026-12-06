# Skill-Writer Plan: Recover a plan that went stale against its spec

Main plan: [plan.md](plan.md)

## Shared contracts

The skill-writer agent consumes contract 1 (`plan_recovery.sh`: no-flag menu, `--diff`, `--restamp`, `--replan`, its output lines and exit codes `0`/`1`/`2`/`3`/`4`/`130`) and contract 2 (`checkout_from_main.sh <repo_path> <id> --if-exists` printing `STATUS=absent|ok|conflict`). See [plan.md](plan.md#shared-contracts).

## Steps

- [01 — Bootstrap issue-<id> early in plan-issue](skill-writer/01-early-bootstrap.md)
- [02 — Add the stale-plan step to plan-issue](skill-writer/02-stale-plan-step.md)
- [03 — Point the spec-blocked docs at plan-issue](skill-writer/03-spec-blocked-pointers.md)

## Notes
- Every TTY prompt goes through `plan_recovery.sh`. The step must handle its exit-`4` `FALLBACK=chat` with one `AskUserQuestion` built only from the `OPTION=` lines (`skill-reviewer` checks this).
- `auto-plan-issue` is not changed (#939: no automatic re-planning).
