# Issue: Spec revision stamp in plans and drift check

## Description

Part of #939 (spec consumption in `auto-fix-issue`). When an issue declares a spec hub, `auto-plan-issue` and `plan-issue` write a `Spec: [<hub title>](<hub path>)` line into the plan, but they do not record which revision of the spec the plan was built from. This issue adds a revision stamp to the plan and a native command that reports whether the spec has drifted since then. Acting on the result belongs to #994.

Depends on #938 (pointer format and resolver).

## Problem

A spec can change between planning and implementation: an enhancement issue refines it, or the fold removes it. `auto-fix-issue` has no way to notice, so specialists may implement a plan that no longer matches its spec.

## Expected Behavior

- Every plan built from a ready spec carries a `Spec revision:` line right after its `Spec:` line.
- `arcanum/_lib/spec_drift.sh <repo_path> <plan_dir>` reports whether the plan's stamped revision still matches the spec on disk, in one of five states: `none`, `changed`, `unstamped`, `no_spec`, `missing`.
- The command only reports, never decides. Plans written before this change keep working and report `unstamped`.

## Solution

### Spec revision

The spec revision is a content hash: sha256 over the hub followed by its parts, in the order the resolver lists them (`HUB=` then each `PART=`). Each file contributes its repo-relative path and its content, so renaming or reordering a part changes the hash too. It is written as `sha256:<hex>`.

A content hash was chosen over the SHA of the last commit that touched the spec because it survives squash merges and history rewrites, ignores commits that leave the content unchanged, and does not depend on which branch is checked out. The cost is that the hash cannot show what changed. The failure message names the hub instead, and `git log -- <hub dir>` gives the history.

### Stamp in the plan

Right after the existing `Spec: [<hub title>](<hub path>)` line, the plan carries one line:

```markdown
Spec revision: `sha256:<hex>`
```

It goes wherever the `Spec:` line goes: `## Context` of the file that holds the plan, or `## Overview` of `plan.md` for a split plan or a Case A2 pointer. Both `auto-plan-issue/steps/write_plan.md` ("Record the spec") and `plan-issue/steps/write_and_confirm.md` ("Record the spec in the plan") write it. The hash always comes from the command's stamp mode (below), never computed by hand.

### Drift-check command

A native `core/` command (`spec-drift`) with a thin `arcanum/_lib/spec_drift.sh` shim, native-only like `spec_resolve.sh`, and a `"native"` entry in `arcanum/_lib/migration-status.json`:

```text
spec_drift.sh <repo_path> <plan_dir>            # check
spec_drift.sh <repo_path> --stamp <hub_path>   # print REVISION=sha256:... for a hub
```

Check mode reads the `Spec:` and `Spec revision:` lines from the plan (`plan.md` first, then the single-agent file when the plan is a Case A2 pointer), computes the current revision of that hub, and prints:

```text
PLAN_SPEC=<hub path or empty>
PLAN_REVISION=<sha256:... or empty>
CURRENT_REVISION=<sha256:... or empty>
DRIFT=none|changed|unstamped|no_spec|missing
```

- `no_spec`: the plan has no `Spec:` line.
- `unstamped`: the plan has a `Spec:` line but no `Spec revision:` line (a plan written before this change).
- `missing`: the hub or one of its parts no longer exists, for example after the fold. `CURRENT_REVISION` is empty.
- `changed`: both revisions exist and differ.
- `none`: both revisions exist and are equal.

Every state exits `0`. An error (bad arguments, an unreadable plan, a path outside the allowlist) exits `1` with `arcanum: <message>` on stderr. The command only reports: what each state means for `auto-fix-issue` belongs to #994, and so does comparing the plan's hub with the issue's pointer, which uses the resolver.

### Edge cases

- **Restored spec files:** `auto-plan-issue` commits them together with the plan, so the stamp is computed after the restore, from the files as they are on disk.
- **Path safety:** the hub path read from the plan goes through the resolver's allowlist (`SpecHubPointer`): it must be rooted at `docs/agents/specs/`, with no absolute path and no `..`. Anything else is an error.

### Scope

In scope:
- the hash definition
- the stamp written by `auto-plan-issue` and `plan-issue`
- the command, its shim and its `migration-status.json` entry
- a section in `docs/agents/architecture/spec-pipeline.md` describing the stamp and the command

Out of scope: calling the check from `auto-fix-issue` and any failure policy (#994), and what specialists are told about the spec (#995).

No per-repo migration: plans are transient pipeline files, and an old plan simply reports `unstamped`.

### Testing

- Specs for the hash: deterministic, and sensitive to content, part order and part path.
- Specs for each `DRIFT` state, for stamp mode, and for rejection by the allowlist.
- An engine-dispatch spec for the shim, like `specResolveEngineDispatch_spec.js`.

## Benefits

- Gives #994 a deterministic signal to stop `auto-fix-issue` from implementing against a spec that changed after planning.
- Keeps the decision out of this command, so its contract stays small and reusable.
