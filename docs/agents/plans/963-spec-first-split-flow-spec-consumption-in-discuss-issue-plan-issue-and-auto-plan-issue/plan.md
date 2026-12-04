# Plan: Spec-first split flow: spec consumption in discuss-issue, plan-issue and auto-plan-issue

Issue: [963-spec-first-split-flow-spec-consumption-in-discuss-issue-plan-issue-and-auto-plan-issue.md](../../issues/963-spec-first-split-flow-spec-consumption-in-discuss-issue-plan-issue-and-auto-plan-issue.md)

## Overview
Wire the shared spec resolver (`arcanum/_lib/spec_resolve.sh`, #961) and the shared dialogue (`arcanum/_lib/spec_dialogue.sh` + `discuss-issue/steps/spec_dialogue.md`, #962) into `discuss-issue`, `plan-issue` and `auto-plan-issue`, record the spec in the plan, and pass an `auto-plan-issue` spec failure on through `auto-resolve-issue` and `auto-fix-all` without prompting. The only code change is an `--extra-path` option on `commit_plan.sh` (shell twin and native command, kept in parity), so restored spec files are committed together with the plan.

Spec: [docs/agents/specs/spec-first-split-flow/specs.md](../../specs/spec-first-split-flow/specs.md) — [dialogue.md](../../specs/spec-first-split-flow/dialogue.md) (precedence rule, automation behaviour), [interaction.md](../../specs/spec-first-split-flow/interaction.md#the-resolver-dialogue), [resolver.md](../../specs/spec-first-split-flow/resolver.md), [testing.md](../../specs/spec-first-split-flow/testing.md#criterion-3-the-hub-is-read-before-planning). The spec wins on technical detail; the issue on scope.

## Agents involved

- [scripter](scripter.md)
- [node](node.md)
- [skill-writer](skill-writer.md)

## Shared contracts

### `commit_plan.sh --extra-path`

```text
auto-plan-issue/scripts/commit_plan.sh <repo_path> <plan_dir> <id> <model_name> <model_email> [--extra-path <path>]...
```

- `--extra-path` is optional and repeatable; it may appear only after the five positional arguments.
- Each `<path>` is repo-relative and must start with `docs/agents/specs/`, contain no `..` segment, not be absolute, and exist in the working tree. Any violation: exit `1`, `arcanum: <message>` (native) / an error line on stderr (shell), **nothing staged or committed**.
- Valid extra paths are staged together with `<plan_dir>` and go into the **same** plan commit (same message template, `type=docs`, `scope=plan`, subject `add implementation plan`, agent `architect`). Without `--extra-path` the behaviour is byte-for-byte unchanged.
- Shell (`commit_plan_shell.sh`) and native (`AutoPlanIssueCommitPlan.js`) must stay in parity (`autoPlanIssueCommitPlanParity_spec.js`).

### `auto-plan-issue` spec failure summaries

`auto-plan-issue` fails with step `resolve spec` and a `FINISH_SUMMARY` / report summary starting with exactly one of these prefixes:

- `spec not ready: <REASON> at <path>` (optionally followed by `; <MESSAGE>` from `spec_resolve.sh`).
- `spec scope divergence: <one-line description>`.

An ordinary resolver error (exit 1) uses neither prefix.

### `OUTCOME=spec-blocked`

`auto-resolve-issue/steps/process_one_issue.md` reports `OUTCOME=spec-blocked REASON="<FINISH_SUMMARY>"` (instead of `OUTCOME=blocked`) when the nested plan's `FINISH_SUMMARY` starts with either prefix above.

### `SPEC_PROCEED=true`

An invocation flag a nested caller (only `discuss-issue`) passes to `auto-plan-issue/steps/run.md` alongside `NESTED=true`, meaning the user chose "proceed without the spec" in this session. Never persisted.
