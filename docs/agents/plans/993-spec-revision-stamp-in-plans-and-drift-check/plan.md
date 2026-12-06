# Plan: Spec revision stamp in plans and drift check

Issue: [993-spec-revision-stamp-in-plans-and-drift-check.md](../../issues/993-spec-revision-stamp-in-plans-and-drift-check.md)

## Overview

Add a native `spec-drift` command that computes a content-hash revision for a spec hub and its parts, and that compares the revision stamped in a plan with the current one. Expose it through an `arcanum/_lib/spec_drift.sh` shim, native-only like `spec_resolve.sh`. Then make `auto-plan-issue` and `plan-issue` stamp that revision next to the plan's existing `Spec:` line, and document both in `spec-pipeline.md`. The command only reports. Failure policy belongs to #994.

## Agents involved

- [node](node.md)
- [scripter](scripter.md)
- [skill-writer](skill-writer.md)

## Shared contracts

### Command name and invocation

- Native command: `spec-drift`, registered in `core/lib/core/commands.js` as `{ module: 'commands/shared/SpecDrift.js', method: 'run', context: 'repo' }`.
- Shim: `arcanum/_lib/spec_drift.sh <repo_path> <plan_dir>` (check mode) and `arcanum/_lib/spec_drift.sh <repo_path> --stamp <hub_path>` (stamp mode). The repo path is forwarded as the first native argument, exactly like `spec_resolve.sh`.
- `<plan_dir>` is a path relative to `<repo_path>` (for example `docs/agents/plans/993-...`), or absolute.
- `arcanum/_lib/migration-status.json` entry: `"spec-drift": "native"`.
- Needs: `--native-only --needs=global-config` and `HOME` forwarded. No `gh`: the command never touches GitHub, and git is not needed either, because the revision is a content hash.

### Revision format

`sha256:<64 lowercase hex>`: sha256 over the hub followed by each part, in the order `SpecResolver` lists them (`hub`, then `parts`). For each file the hashed input is `<repo-relative path>\n<byte length>\n<content>`, so content, part order and part path all change the hash and no two files can collide by concatenation.

### Stamp line in a plan

Immediately after the `Spec: [<hub title>](<repo-relative hub path>)` line:

```markdown
Spec revision: `sha256:<hex>`
```

Parsing rules, used by the command:
- `Spec:` line: `^Spec: \[[^\]]*\]\(([^)\s]+)\)` at column 0. Group 1 is the hub path. The first match wins.
- `Spec revision:` line: ``^Spec revision: `(sha256:[0-9a-f]{64})` `` at column 0. The first match wins.
- Files read, in order: `<plan_dir>/plan.md`. If it has no `Spec:` line, read the first `<plan_dir>/*.md` file other than `plan.md` (sorted) that has one, which covers the Case A2 pointer and keeps Case B (where the line is in `plan.md`'s Overview) working.

### Output

Stamp mode prints exactly one line, `REVISION=sha256:<hex>`, and exits 0 when the hub resolves `ready`. When the hub is missing or partial, or the path is invalid, it exits 1 with `arcanum: <message>`.

Check mode always prints these four lines, in this order, and exits 0:

```text
PLAN_SPEC=<hub path or empty>
PLAN_REVISION=<sha256:... or empty>
CURRENT_REVISION=<sha256:... or empty>
DRIFT=none|changed|unstamped|no_spec|missing
```

Precedence: `no_spec` (no `Spec:` line), then `missing` (resolver says `not_ready` with reason `missing` or `partial`), then `unstamped` (no `Spec revision:` line), then `changed`, then `none`. `CURRENT_REVISION` is filled whenever the hub resolves `ready`, including for `unstamped`.

Errors (exit 1, `arcanum: <message>` on stderr): a wrong argument count or an unknown flag (usage), no `plan.md` in `<plan_dir>`, a hub path that fails `SpecHubPointer.isHubPath`, or a resolver result of `not_ready` with reason `invalid`.

## Notes

- No GitHub access and no issue id: comparing the plan's hub with the issue's pointer is #994's job, through `spec_resolve.sh`.
- No per-repo migration: a plan without a stamp reports `unstamped`.
