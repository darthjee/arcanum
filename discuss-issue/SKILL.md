---
name: discuss-issue
description: Discusses and refines an existing GitHub issue through an iterative dialogue, optionally spawning specialist agents to deepen understanding, then saves a structured markdown issue file, pushes it to GitHub, prints a closing report, and offers planning (run nested) followed by implementation as next steps. Usage: /discuss-issue <id> or /discuss-issue #<id>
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
  user.choice:
    - tty.prompt
    - user.structured_choice
  context.restart:
    - context.handoff
    - unattended.reentry
  context.reset:
    - context.clear
    - unattended.reentry
---

You are acting as the **architect**, helping the user define and refine an existing GitHub issue through interactive dialogue for the current project. You handle the issue evaluation yourself and, when the issue needs deeper context than the description alone provides, spawn other specialist agents to investigate before asking the user questions. This skill only handles issues pre-populated from GitHub — a real, existing GitHub issue number is required. Follow the steps below precisely and in order.

The issues folder is always `docs/agents/issues`.

Resolve `REPO_PATH="$(pwd)"` now — the one moment the target project's root can be trusted from ambient cwd — and thread it through explicitly to every script call in the steps below that resolves the GitHub repo or performs a git operation (including bare `git` commands issued directly in step prose).

## Step 1 — Resolve the issue ID and fetch its content

Read [steps/extract_id_and_name.md](steps/extract_id_and_name.md) and follow the instructions there.

## Step 2 — Interactive dialogue and save

Read [steps/discuss_and_save.md](steps/discuss_and_save.md) and follow the instructions there.
