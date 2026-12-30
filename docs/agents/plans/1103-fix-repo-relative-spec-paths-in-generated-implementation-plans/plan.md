# Plan: Fix repo-relative spec paths in generated implementation plans

Issue: [1103-fix-repo-relative-spec-paths-in-generated-implementation-plans.md](../../issues/1103-fix-repo-relative-spec-paths-in-generated-implementation-plans.md)

## Overview
The `Spec:` line is currently composed by the model, which confuses it with the plan-relative "Relies on:" links. `spec_drift.sh --stamp` will print the exact canonical line for the skills to copy verbatim, and `commit_plan.sh` will validate every `Spec:` line in every top-level plan file, not only the first one found.

## Agents involved

- [node](node.md)
- [scripter](scripter.md)
- [skill-writer](skill-writer.md)

## Shared contracts

1. `arcanum/_lib/spec_drift.sh <repo_path> --stamp <hub_path>` prints two lines, in this order:
   - `REVISION=sha256:<64 hex>` (unchanged)
   - `SPEC_LINE=Spec: [<hub title>](<hub_path>)` (new)
   `<hub_path>` is the canonical repo-relative hub path exactly as validated. `<hub title>` is the hub's first H1 without a leading `Spec: `, with `[`, `]`, CR and LF removed; when empty or absent, the topic slug. Exit codes are unchanged.
2. `commit_plan.sh` (native and shell, identical behaviour): every line matching `^Spec:<whitespace>` in every top-level `*.md` of the plan directory (`plan.md` first, then the rest sorted) must be `Spec: [<title>](<canonical hub path>)`. The first offending line fails with the existing error message, naming its file; nothing is staged.
