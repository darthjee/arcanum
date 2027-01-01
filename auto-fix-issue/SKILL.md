---
name: auto-fix-issue
description: Autonomously implements a planned issue with no user interaction. Discovers the specialist agents involved in the plan, dispatches them in parallel, reviews and re-dispatches until correct, then opens or marks ready a pull request. Usage: /auto-fix-issue <id> or /auto-fix-issue #<id>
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
../arcanum/_lib/capability_check.sh "$REPO_PATH" auto-fix-issue subagent.dispatch
```

On a non-zero exit, do not spawn: relay the `DIAGNOSTIC=` lines (or the error) and end with the `failed` report, relayed verbatim: `../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill auto-fix-issue --status failed --summary "<diagnostic>"`.

Spawn:

> Agent(subagent_type: "architect", prompt: "Read steps/run.md (resolved relative to the `auto-fix-issue` skill folder) and follow it. ARGUMENTS: `<raw skill arguments>` REPO_PATH: `<resolved_path>`")

Wait for the agent to finish, then relay its closing report (the `finish_report.sh` block) to the user verbatim — do not summarize or reinterpret it.
