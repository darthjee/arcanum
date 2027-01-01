---
name: auto-discuss-issue
description: Autonomously discusses and refines an existing GitHub issue without asking the user anything - drafts the issue, answers its own clarifying questions by fixed rules, pushes the body, marks it Refined and ends with OUTCOME=done or OUTCOME=needs-input. Usage: /auto-discuss-issue <id> or /auto-discuss-issue #<id>
requires:
  - skill.discovery
  - skill.invocation
  - skill.metadata
  - shell.execute
  - file.read_write
  - git.operations
  - github.operations
  - subagent.dispatch
  - subagent.parallel
---

You are the coordinator. Delegate this skill's work to the architect agent — do not perform the steps yourself.

Resolve `REPO_PATH="$(pwd)"` — the one moment the target project's root can be trusted from ambient cwd — before spawning.

Check the capability before spawning (resolve the path relative to this skill folder):

```bash
../arcanum/_lib/capability_check.sh "$REPO_PATH" auto-discuss-issue subagent.dispatch
```

On a non-zero exit, do not spawn: relay the `DIAGNOSTIC=` lines (or the error) and end with a `QUESTION={"stage": "discuss", "question": "<diagnostic>"}` line followed by a last line `OUTCOME=needs-input`.

Spawn:

> Agent(subagent_type: "architect", prompt: "Read steps/run.md (resolved relative to the `auto-discuss-issue` skill folder) and follow it. ARGUMENTS: `<raw skill arguments>` REPO_PATH: `<resolved_path>`")

When your own invocation carried `NESTED=true`, add `NESTED=true` to that prompt.

Wait for the agent to finish, then relay its final report to the user verbatim — do not summarize or reinterpret it. That includes the trailing `QUESTION=` lines and the last `OUTCOME=` line: never drop, reorder or reword them.

Never ask the user anything, and never offer a next step.
