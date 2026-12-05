# Plan: Spec-first split flow: split reentrancy (spec-driven implementation split)

Issue: [967-spec-first-split-flow-split-reentrancy-spec-driven-implementation-split.md](../../issues/967-spec-first-split-flow-split-reentrancy-spec-driven-implementation-split.md)

## Overview
Add the spec-driven mode to `/arcanum-split-issue`, as `reentrancy.md` defines it. Two new native-only commands do the deterministic work: `spec-split-mode` (mode detection, readiness gate, breakdown hint) and `spec-coverage` (fold-map coverage bookkeeping and the `## Coverage` table). `spec-flow-draft` and `spec-flow-link` gain a spec-driven branch: implementation types only, confirmed edges, and best-effort fold links. The skill gains a mode-detection step and a new `steps/spec_driven.md`. The Flow C text stays untouched.

Spec: [Spec-first split flow](../../specs/spec-first-split-flow/specs.md)
The spec wins on technical detail; the issue on scope.

## Agents involved

- [node](node.md)
- [scripter](scripter.md)
- [skill-writer](skill-writer.md)

## Shared contracts

### Split manifest (`docs/agents/issues/<id>.split.json`)
`SplitManifest` gains three optional fields. Manifests that lack them still load, and no existing field changes meaning.

```json
{
  "flow": "none",
  "mode": "spec_driven",
  "hub": "docs/agents/specs/<topic>/specs.md",
  "types": { "<id>_01_<slug>.md": "implementation" },
  "coverage": {
    "`resolver.md`": { "title": "Shared resolver" },
    "`fold.md`": { "waived": "<reason the user gave>" }
  },
  "edges": [ { "blocked": "<id>_02_<slug>.md", "blocker": "<id>_01_<slug>.md" } ]
}
```

- `mode` is `null` (absent), `pointer_copy` (a normal split of a pointer-carrying issue) or `spec_driven`. `flow` is always `none` when `mode` is set: both modes are implicitly Flow C, and `mode` is never a config value. `SPEC_FLOWS` is unchanged.
- The `coverage` keys are the **raw first cell** of each non-`drop` row of the hub's `## Fold map`, trimmed, exactly as `spec-coverage units` prints them.

### `spec_split_mode.sh <repo_path> <id> <subcommand>` (native `arcanum-split-issue-spec-split-mode`)
- `detect`: reads the live issue (body and labels) and the manifest. Prints:
  - `MODE=normal|normal_pointer|spec_driven|anomaly`
  - `HUB=<path or empty>`
  - `OVERRIDE=<recorded flow>`, only when the manifest recorded Flow A or B but the issue now has a pointer. The manifest is rewritten in that case.

  For `normal_pointer` it records `{flow: none, mode: pointer_copy, hub}`, and for `spec_driven` it records `{flow: none, mode: spec_driven, hub}`. Exit 0, or exit 1 with `STATUS=failed` and `ERROR=`.
- `gate` (`spec_driven` only): prints `STATE=ready|not_ready`, plus `REASON=` when not ready. When ready it also prints `HUB_STATUS=<Status>` and `READY=yes|no`, with one `OPEN_ENHANCEMENT=<n>` line per open enhancement blocker when the answer is `no`. Exit 0.
- `set <normal|normal_pointer>`: records the fallback mode chosen in the dialogue. It is used after `CHOICE=normal_split`. `normal` deletes the manifest. `normal_pointer` needs a valid pointer, otherwise exit 2. Prints `MODE=`.
- `hint`: prints `HINT=none`, or `HINT_PARENT=<n>` followed by the section body between `HINT_BEGIN` and `HINT_END` lines, with terminal escape sequences stripped. Exit 0.

### `spec_coverage.sh <repo_path> <id> <subcommand>` (native `arcanum-split-issue-spec-coverage`)
- `units`: one `UNIT=<row label>` line per non-`drop` fold-map row of the resolved hub, then `DROP=<row label>` lines for context.
- `cover <unit> <title>` / `waive <unit> <reason>` / `uncover <unit>`: record or clear a mapping. An unknown unit or an empty reason exits 2 with `ERROR=`.
- `check`: prints `STATUS=ok` (exit 0), or `STATUS=gaps` and one `GAP=<unit>` line per uncovered, unwaived unit (exit 2).
- `table <parent_draft_file>`: writes or replaces the `## Coverage` section in the parent draft, in `reentrancy.md`'s exact shape (`| Fold-map row | Covered by |`, with `waived: <reason>` for waivers). Prints `STATUS=ok`.
- `resolve <draft_file>:<new_id>...` (after the push): replaces each covered title with `#<new_id>` inside the live parent's `## Coverage` section only, then updates the issue through `SpecPushGuard`. Prints `STATUS=ok` or `STATUS=failed` and `ERROR=`, always with exit 0, because the step is best-effort.

### `spec_flow_draft.sh` additions (existing native command)
- `stamp <FILE>`: stamps the recorded hub pointer on a draft, with no type. Valid for `mode` `pointer_copy` or `spec_driven`. Prints `STAMPED=<file>`.
- `type <FILE> implementation`, in `spec_driven` mode: records the type and stamps the pointer. Any other type exits 2 with `ERROR=a spec-driven split creates implementation issues only; a new spec cycle needs a new epic`.
- `edge <blocked_draft> <blocker_draft>`: records a confirmed edge (`spec_driven` only). Unknown drafts, self-edges and cycles exit 2.
- `check`, in `spec_driven` mode, verifies:
  - at least one draft, all of type `implementation`;
  - every `coverage[*].title` matches a draft's H1 title;
  - the `spec-coverage check` rules.

  It prints `STATUS=invalid` and `REASON=` (exit 2) on failure.

### `spec_flow_link.sh` spec-driven output (existing native command)
In `spec_driven` mode it:
- labels every sub-issue with the implementation type label;
- creates the recorded `edges` (mapped from drafts to new ids);
- resolves the fold issue.

It prints `FLOW=none`, `MODE=spec_driven`, `STATUS=ok`, `LABELED=<n>`, `LINKED=<n>`, then `FOLD=<n>` or `FOLD=none`. It adds `FOLD_PROBLEM=<text>` when `FOLD=none`, and one `FAILED_LINK=gh api -X POST repos/<owner>/<repo>/issues/<blocked>/dependencies/blocked_by -F issue_id=<blocker database id>` line per link that failed.

Link failures are best-effort: exit 0, and the manifest is deleted only when nothing failed. A label failure or an unreadable manifest is still `STATUS=failed` (exit 1). Flow A/B and Flow C behaviour is unchanged.

### Shims
`spec_split_mode.sh` and `spec_coverage.sh` follow the `spec_flow_link.sh` shim exactly: `engine_dispatch ... --native-only --needs=global-config,gh HOME`, `migration-status.json` status `docker`, and `<repo_path>` forwarded as the first native argument.
