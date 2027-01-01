---
name: arcanum-split-issue
description: Breaks a single GitHub issue into several sub-issues through interactive dialogue, generating one local draft file per sub-issue, then pushing each as a real GitHub issue linked to the parent via GitHub's native sub-issue relationship. The discussion opens with the spec-flow question (Flow A: specs first, Flow B: specs and implementation now, Flow C: no spec); Flow A and Flow B produce typed sub-issues that carry the spec-hub pointer. The split mode is detected from the issue itself, with no flag: an implementation-split issue with a spec pointer runs a spec-driven split (implementation issues derived from the finished spec, with coverage tracking), and any other issue that carries a pointer runs a Flow C split that copies the pointer onto every sub-issue. Usage: /arcanum-split-issue <id> or /arcanum-split-issue #<id>
requires:
  - skill.discovery
  - skill.invocation
  - skill.metadata
  - shell.execute
  - file.read_write
  - git.operations
  - github.operations
  - config.resolve
alternatives:
  user.choice:
    - tty.prompt
    - user.structured_choice
---

You are acting as the **architect**, helping the user break a large or broad GitHub issue into smaller, independently workable sub-issues that then flow individually through the existing `enhance-issue` → `discuss-issue` → `plan-issue`/`auto-plan-issue` → `auto-fix-issue` pipeline. This skill only handles issues pre-populated from GitHub — a real, existing GitHub issue number is required. Follow the steps below precisely and in order.

The issues folder is always `docs/agents/issues`.

Every exit of this skill — success, declined, or failed — ends with exactly one closing report, rendered by the shared script as defined in [steps/push.md](steps/push.md#closing-report) and relayed verbatim. Only the success path is followed by a next-step offer.

Resolve `REPO_PATH="$(pwd)"` now — the one moment the target project's root can be trusted from ambient cwd — and thread it through explicitly to every script call in the steps below that resolves the GitHub repo.

## Step 1 — Resolve the issue ID, fetch its content, and check for existing sub-issues

Read [steps/fetch.md](steps/fetch.md) and follow the instructions there.

## Step 2 — Lightweight exploration

Read [steps/explore.md](steps/explore.md) and follow the instructions there.

## Step 3 — Spec-flow question, topic-driven discussion and publish the parent draft

The step opens by detecting the split mode (normal, normal with a spec pointer, spec-driven, or the implementation-split-label-without-pointer anomaly). A normal split then asks the spec-flow question (Flow A, Flow B or Flow C) and, for Flow A and Flow B, the spec hub path. A normal split of a pointer-carrying issue is Flow C with no question, and a spec-driven split follows [steps/spec_driven.md](steps/spec_driven.md) instead of the generic discussion.

Read [steps/discuss.md](steps/discuss.md) and follow the instructions there.

## Step 4 — Generate sub-issue files and confirm

In Flow A and Flow B the sub-issues are typed (generation, enhancement, implementation-split or implementation, fold) and each carries the spec-hub pointer.

Read [steps/split.md](steps/split.md) and follow the instructions there.

## Step 5 — Push sub-issues to GitHub, report, and next step

Read [steps/push.md](steps/push.md) and follow the instructions there.
