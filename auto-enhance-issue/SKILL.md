---
name: auto-enhance-issue
description: Autonomously enhances an existing GitHub issue without asking the user anything - walks the topic checklist once, resolves every choice by fixed rules, pushes the body and ends with OUTCOME=done or OUTCOME=needs-input. Usage: /auto-enhance-issue <id> or /auto-enhance-issue #<id>
requires:
  - skill.discovery
  - skill.invocation
  - skill.metadata
  - shell.execute
  - file.read_write
  - git.operations
  - github.operations
  - subagent.dispatch
---

You are the coordinator. Delegate this skill's work to the architect agent — do not perform the steps yourself.

Resolve `REPO_PATH="$(pwd)"` — the one moment the target project's root can be trusted from ambient cwd — before spawning.

Check the capability before spawning (resolve the path relative to this skill folder):

```bash
../arcanum/_lib/capability_check.sh "$REPO_PATH" auto-enhance-issue subagent.dispatch
```

On a non-zero exit, do not spawn: relay the `DIAGNOSTIC=` lines (or the error) and end with a `QUESTION={"stage": "enhance", "question": "<diagnostic>"}` line followed by a last line `OUTCOME=needs-input`.

Spawn:

> Agent(subagent_type: "architect", prompt: "Read steps/run.md (resolved relative to the `auto-enhance-issue` skill folder) and follow it. ARGUMENTS: `<raw skill arguments>` REPO_PATH: `<resolved_path>`")

When your own invocation carried `NESTED=true`, add `NESTED=true` to that prompt.

Wait for the agent to finish, then relay its final report to the user verbatim — do not summarize or reinterpret it. That includes the trailing `QUESTION=` lines and the last `OUTCOME=` line: never drop, reorder or reword them.

Never ask the user anything, and never offer a next step.
