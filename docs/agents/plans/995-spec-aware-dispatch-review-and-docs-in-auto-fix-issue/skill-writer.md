# Skill-writer Plan: Spec-aware dispatch, review and docs in auto-fix-issue

Main plan: [plan.md](plan.md)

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

## Steps

- [01 — Keep the spec paths from Step 2b and handle divergence in run.md](skill-writer/01-run-md.md)
- [02 — Spec context in dispatch instructions](skill-writer/02-dispatch-agents.md)
- [03 — Spec-aware review and re-dispatch](skill-writer/03-review-and-redispatch.md)

## Notes

- Keep logic out of the markdown: the skill only reads the `HUB=`/`PART=` lines the script prints. It never parses the plan's `Spec:` line or the hub's `## Parts` itself.
- Instructions given to specialists must not ask for behaviour a pipeline script does not support (see `dispatch_agents.md`'s existing rule).
