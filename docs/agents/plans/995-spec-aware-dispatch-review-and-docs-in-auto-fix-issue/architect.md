# Architect Plan: Spec-aware dispatch, review and docs in auto-fix-issue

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

## Implementation Steps

### Step 1 — Fix-step preflight section

In `docs/agents/architecture/spec-pipeline.md` § Fix-step preflight, replace "For every verdict it exits 0 and prints exactly two lines" and the two-line block. Document the `HUB=`/`PART=` lines exactly as in the contract, including the example, and say why they exist: the consumer reads only resolver-validated paths, never paths taken from issue-body or hub text. Extend "Who uses it" to say that `auto-fix-issue` keeps `HUB`/`PART` for Steps 3 to 5, and that Step 2b re-runs on every resume, so they are always fresh.

### Step 2 — `auto-fix-issue` consumption and stale statements

- Add a subsection (e.g. "`auto-fix-issue` consumption", after Fix-step preflight). It covers:
  - the preflight and drift (link to the existing sections);
  - the dispatch context (hub always; parts by relevance, read when in doubt);
  - who receives it (specialists, the architect on an unowned plan, the Step 5 review and re-dispatches);
  - the precedence rule;
  - the `Spec over plan:` commit line;
  - the `spec scope divergence:` failure, including the join rule for several divergences;
  - the fact that PR-comment re-dispatches are not covered yet (#1000).
- § Spec dialogue → **Automation**: replace "`auto-plan-issue` is the only automated skill that calls the resolver" with: `auto-plan-issue` calls it directly, and `auto-fix-issue` reaches it through `spec-preflight`. Add that automation never asks on a scope divergence: it fails with `spec scope divergence:`, unlike the interactive "the consumer asks the user" rule.
- The consumer table ("Downstream skills never read a flow value"): add a row for `auto-fix-issue`, which reads the pointer through `spec-preflight` (resolver plus drift).
- Grep `docs/agents/` and the skill folders for any other statement that `auto-fix-issue` does not call the resolver, and fix it. Skill step files are `skill-writer`'s; if one turns up there, note it in your report instead of editing it.

## Files to Change

- `docs/agents/architecture/spec-pipeline.md`: the preflight output, a new consumption subsection, the Automation bullets and the consumer table.

## Notes

- You are the only agent editing `spec-pipeline.md` in this issue.
