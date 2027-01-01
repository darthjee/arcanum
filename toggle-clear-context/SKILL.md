---
name: toggle-clear-context
description: Toggles the clear_context setting for auto-fix-all. When enabled and invoked via /loop, auto-fix-all clears its conversation context between issues through the arcanum-next-step mod, or, without the mod, restarts via ScheduleWakeup without freeing context. Usage: /toggle-clear-context
requires:
  - skill.discovery
  - skill.invocation
  - skill.metadata
  - shell.execute
  - file.read_write
  - config.resolve
---

You are acting as the **architect**. Toggle the `clear_context` setting — no user interaction.

## Step 1 — Resolve REPO_PATH

Resolve `REPO_PATH="$(pwd)"` now — the one moment the target project's root can be trusted from ambient cwd.

## Step 2 — Toggle the setting

Run:

```bash
../auto-fix-all/scripts/config.sh toggle "$REPO_PATH" clear_context
```

## Step 3 — Report

Report the new value: "clear_context is now ON" or "clear_context is now OFF (auto-fix-all will loop in the same context)".

Note: the setting only takes effect when `auto-fix-all` is invoked via `/loop /auto-fix-all <ids>`. With the `arcanum-next-step` mod loaded, the context is really cleared and the next issue starts right after the turn ends. Without the mod, `auto-fix-all` prints a `clear skipped: <reason>` line and restarts through a 60-second `ScheduleWakeup`, which keeps the conversation context.
