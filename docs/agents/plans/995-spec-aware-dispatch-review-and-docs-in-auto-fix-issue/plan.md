# Plan: Spec-aware dispatch, review and docs in auto-fix-issue

Issue: [995-spec-aware-dispatch-review-and-docs-in-auto-fix-issue.md](../../issues/995-spec-aware-dispatch-review-and-docs-in-auto-fix-issue.md)

## Overview

When `spec-preflight` passes, it will also print the spec hub and part paths the resolver validated (`HUB=`/`PART=`). `auto-fix-issue` keeps those from Step 2b and passes them, together with the precedence rule, to every implementer: specialist dispatch, the architect's own run on an unowned plan, the Step 5 review and every re-dispatch. A scope divergence ends the run with a verbatim `spec scope divergence:` summary, which the orchestrators already map to `spec-blocked`. `spec-pipeline.md` documents how `auto-fix-issue` consumes the spec.

## Agents involved

- [node](node.md): `SpecPreflight` output and specs.
- [scripter](scripter.md): `spec_preflight.sh` header comment.
- [skill-writer](skill-writer.md): `auto-fix-issue` steps.
- [architect](architect.md): `docs/agents/architecture/spec-pipeline.md`.

## Shared contracts

### `spec-preflight` output (produced by `node`, documented by `scripter` and `architect`, consumed by `skill-writer`)

`arcanum/_lib/spec_preflight.sh <repo_path> <issue_id> <plan_dir>` keeps exit 0 for every verdict. Its first two stdout lines are unchanged: `PREFLIGHT=ok|fail`, then `SUMMARY=<summary>`.

- **`PREFLIGHT=fail`**: exactly those two lines, nothing more.
- **`PREFLIGHT=ok`, issue without a pointer (verdict rule 2)**: a third line, `HUB=` (empty), and no `PART=` lines.
- **`PREFLIGHT=ok`, ready spec on the same hub (rules 6a/6b)**: `HUB=<repo-relative hub path>` (the resolver's `result.hub`), then one `PART=<repo-relative part path>` line per entry of the resolver's `result.parts`, in that order. A single-file hub has no `PART=` lines.

Example (6a, a folder hub with two parts):

```text
PREFLIGHT=ok
SUMMARY=
HUB=docs/agents/specs/topic/specs.md
PART=docs/agents/specs/topic/api.md
PART=docs/agents/specs/topic/storage.md
```

Paths are written as the resolver returns them, with no quoting. Any `\r`/`\n` in them is replaced by a space, as `SUMMARY` already does.

### Spec context and precedence (defined by `skill-writer`, documented by `architect`)

- **Precedence rule:** the spec wins on technical detail; the issue and plan win on scope.
- **Technical-detail note:** each difference goes on its own line in the `<optional body>` of `commit_change.sh`, as `Spec over plan: <what the plan said> -> <what the spec says, and what was done>`.
- **Scope divergence:**
  - The implementer stops without committing the divergent work and reports blocked with a single-line reason, `spec scope divergence: <description>`.
  - `auto-fix-issue` fails with that reason as the whole finish-report summary, verbatim.
  - When several are reported in one round, keep the prefix once and join the descriptions with `; `, in `list_plan_agents.sh` order.

## Notes

- The issue has no spec pointer, so this plan carries no `Spec:` line.
- Out of scope: PR-comment re-dispatches in `auto-resolve-issue/steps/handle_comment.md` (follow-up #1000), per-agent part lists in plans, PR-body notes, and orchestrator changes.
- `auto-plan-issue/steps/write_plan.md` holds no statement that `auto-fix-issue` does not call the resolver, so it is not changed.
