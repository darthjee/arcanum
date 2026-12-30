# Skill Writer Plan: Shared global config: keep a migration pointer per global file

Main plan: [plan.md](plan.md)

## Shared contracts

`SHARED=<v>` may follow `GLOBAL=<v>` in the fallback output.

## Implementation Steps

### Step 1 — Migrate skill
Mention the optional `SHARED=` line, and state that an `instructions` entry must treat the global writer's `was not written` warning as a failure and not mark the entry complete.
Relies on: [Skipped or refused writes](../../specs/harness-neutral-global-config/runtime.md#skipped-or-refused-writes)

## Files to Change
- `arcanum-migrate/SKILL.md`
