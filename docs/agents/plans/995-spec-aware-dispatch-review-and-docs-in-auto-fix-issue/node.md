# Node Plan: Spec-aware dispatch, review and docs in auto-fix-issue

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

### Step 1 — Extend `SpecPreflight` output

In `core/lib/commands/shared/SpecPreflight.js`:

- `run` passes the `inspect` result to `#format`, so the format can see `result`.
- `#format` appends the `HUB=`/`PART=` lines per the contract, only when the summary is empty (ok):
  - `result.state === 'none'` → `HUB=` with no parts;
  - `result.state === 'ready'` → `HUB=<result.hub>` plus one `PART=` line per `result.parts`.
- Strip `\r`/`\n` from the paths the same way `SUMMARY` does.
- Update the class JSDoc "Output" paragraph to describe the new lines.

`inspect` keeps its signature and return value, so `plan-recovery`, which reuses it, is unaffected.

### Step 2 — Specs

- `core/spec/lib/commands/shared/SpecPreflight_spec.js`: the `output` helper gains optional hub/parts. Assert:
  - rule 2 prints `HUB=`;
  - 6a and 6b print `HUB=` and the `PART=` lines in resolver order;
  - a single-file hub prints `HUB=` with no `PART=`;
  - every `fail` row (1, 3, 4, 5, 6c, 6d) prints exactly two lines.
- `core/spec/bin/specPreflightEngineDispatch_spec.js`: update the expected `ok` stdout fixtures to carry the new line(s) produced by the fixture under test.

## Files to Change

- `core/lib/commands/shared/SpecPreflight.js`: emit `HUB=`/`PART=` on ok; update the JSDoc.
- `core/spec/lib/commands/shared/SpecPreflight_spec.js`: new cases for the output lines.
- `core/spec/bin/specPreflightEngineDispatch_spec.js`: updated `ok` fixtures.

## CI Checks

- `core`: `make core-test` / the `core` CircleCI job (run via `scripts/run_checks.sh node`).

## Notes

- Do not edit `docs/agents/architecture/spec-pipeline.md`. `architect` documents the contract there, which avoids two parallel edits to one file.
