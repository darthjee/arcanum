# Scripter Plan: Spec-aware dispatch, review and docs in auto-fix-issue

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

## Implementation Steps

### Step 1 — Update the shim's output comment

In `arcanum/_lib/spec_preflight.sh`, the header comment's "Output and exit code" paragraph currently says "exactly two stdout lines". Rewrite it per the contract: the two lines, then on `PREFLIGHT=ok` the `HUB=` line and zero or more `PART=` lines. The shim's code does not change.

## Files to Change

- `arcanum/_lib/spec_preflight.sh`: header comment only.

## CI Checks

- `arcanum/_lib`: `scripts/run_checks.sh scripter`.
