---
name: auto-plan-issue
description: Autonomously creates an implementation plan for an existing issue, without asking the user anything. Explores the codebase freely, splits the plan across specialist agents when the target project defines any in .claude/agents/, and commits the result. Usage: /auto-plan-issue <id> or /auto-plan-issue #<id>
requires:
  - skill.discovery
  - skill.invocation
  - skill.metadata
  - shell.execute
  - file.read_write
  - git.operations
  - github.operations
  - config.resolve
  - subagent.dispatch
  - unattended.loop
alternatives:
  context.restart:
    - context.handoff
    - unattended.reentry
  context.reset:
    - context.clear
    - unattended.reentry
---

You are the coordinator. Delegate this skill's work to the architect agent — do not perform the steps yourself.

Resolve `REPO_PATH="$(pwd)"` — the one moment the target project's root can be trusted from ambient cwd — before spawning.

Check the capability before spawning (resolve the path relative to this skill folder):

```bash
../arcanum/_lib/capability_check.sh "$REPO_PATH" auto-plan-issue subagent.dispatch
```

On a non-zero exit, do not spawn: relay the `DIAGNOSTIC=` lines (or the error) and end with the `failed` report, relayed verbatim: `../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill auto-plan-issue --status failed --summary "<diagnostic>"`.

Spawn:

> Agent(subagent_type: "architect", prompt: "Read steps/run.md (resolved relative to the `auto-plan-issue` skill folder) and follow it. ARGUMENTS: `<raw skill arguments>` REPO_PATH: `<resolved_path>`")

Wait for the agent to finish, then relay its final report to the user verbatim — do not summarize or reinterpret it.

If the report's last line is `AUTO_NEXT=<cmd>` (only a top-level run whose `next_step.auto.auto-plan-issue` is `true` prints it; see the Auto-next section of steps/run.md), relay everything above that line, but not the line itself.

Before invoking it, run:

```bash
../arcanum/_lib/capability_check.sh "$REPO_PATH" auto-plan-issue unattended.loop
```

On a non-zero exit, do not invoke it: relay the `DIAGNOSTIC=` lines (or the error), print "Next step: `<cmd>` (run it manually)" and end.

Then invoke `<cmd>` (always `/loop /auto-resolve-issue <id>`) inline, in the same session, through the `loop` skill (`Skill(loop, "/auto-resolve-issue <id>")`), as a **chained** top-level run — no `NESTED=true`. It prints its own report.

If the line just before `AUTO_NEXT=<cmd>` is `AUTO_CLEAR=true` (the run's `auto_next.sh` also printed `CLEAR=true`), relay everything above both lines, never either control line.

Before that hand-off, run:

```bash
../arcanum/_lib/capability_check.sh "$REPO_PATH" auto-plan-issue context.restart context.reset
```

On a non-zero exit, do not hand off: relay the `DIAGNOSTIC=` lines (or the error) and go to level 3 (in place).

Otherwise, instead of the inline `Skill(loop, …)` call, hand off `<cmd>` per [Clearing](../docs/agents/architecture/skill-finish.md#clearing) applying its levels in order: level 1 (the mod's `handoff` tool, if listed); after any level-1 error other than `a handoff is already pending`, or with no tool listed, level 2 (`ScheduleWakeup`, loaded via `ToolSearch` if deferred); level 3 (in place) only if level 2 is unavailable or fails. Level 3 (in place) is the inline `Skill(loop, "/auto-resolve-issue <id>")` call above, preceded by the `clear skipped: <reason>` line. Never re-read config: the control lines are the only source of truth.
