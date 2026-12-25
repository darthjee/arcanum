# Auto-fix-all autonomous pipeline: Needs Input label, defaults and migrations

**Spec hub:** [docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)

## Description

A flagged issue is marked with a new `Needs Input` label, which arcanum does not know yet.

This issue implements part of the spec for #1018. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [blocker-handling.md#label](docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#label), [blocker-handling.md#migration](docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#migration), [blocker-handling.md#testing](docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#testing)

## Problem

The autonomous pipeline has no label to mark an issue that is waiting on an answer from the user. `Question` means the opposite: a human asking the agent.

## Expected Behavior

- The label is known to shell and native code, and spawned issues never inherit it.
- Both migrations are safe to re-run.
- `core/spec` covers the tag and default-label tables, including shell parity.

## Solution

- Add the `Needs Input` label (canonical tag `needs_input`, colour `d93f0b`) as a non-actionable pipeline tag in `arcanum/_lib/tags.sh` and `core/lib/utils/issue/Tags.js`, not in `ACTIONABLE_TAGS`.
- Add it to the default labels in `init-claude/scripts/lib/label_config.sh` and `core/lib/services/LabelConfig.js`.
- Add a `repo` migration (creates the label only if missing) and a `local` migration (adds it to `.claude/state/init-claude-config.json` when that file exists) under `arcanum/migrations/repos/next/`.
- Carry the `**Implements:**` links above to the hub sections this issue implements.

### Scope boundaries

In scope: defining the label (tag tables, default labels, the two migrations), its row in the tag table of `docs/agents/architecture/issue-tags.md`, and tests. Out of scope: applying or removing the label (#1027, #1030, #1031), the `monitor-issues` rewrite skip (#1030), and folding the spec text (#1019).

### Alternative solutions

Reusing `Question` is rejected by the spec: it means a human asking the agent, and `monitor-issues` watches for it.

### Edge cases

- A label named `Needs Input` in any letter case already exists: reuse it, never rename or recolour it.
- The repo has more than 30 labels: list them with an explicit `--limit`.
- `.claude/state/init-claude-config.json` is missing: the `local` migration prints a line and does nothing. An existing entry of the same name is left untouched.
- The colour `d93f0b` is also used by `Automated`. This is intentional per the spec.

### Backward compatibility

Purely additive. `needs_input` is added to both directions of the shell table and to `LABEL_TO_TAG`, so spawned issues strip it through the existing pipeline-tag filter with no change to the spawn code.

### Testing strategy

Under `core/spec`: the tag table (`Tags_spec`), the default pairs (`LabelConfig_spec`, 29 entries), shell and native parity, the stripping of the label on spawned issues, and a spec for both migrations (created, already present, missing config, re-run), following the spec type label migration specs.

### Performance and security considerations

None.

### Migration

Two entries in `arcanum/migrations/repos/next/`, scaffolded with `arcanum/migrations/generate_next.sh --type script`: one with `applies_to: repo` (live GitHub label) and one with `applies_to: local` (checkout config). Both are `skippable`, idempotent and silent, with no prompt, like the spec type label migrations in `2.6.0`. Specs and docs cite each file as `per-repo-migrations.md` requires.

### Autonomous decisions

- **Position in the default list:** appended at the end, so existing order and index assertions are untouched.
- **Docs:** add the tag table row now, so the table matches the code before the fold.
- **Skippable migrations:** yes, following the label migration precedent.
- **Ownership:** `scripter` for shell and migrations, `node` for `core/`.

### Dependencies

None.

## Benefits

Later pipeline issues (#1027, #1030, #1031) can flag and skip issues with a label that shell and native code both understand.
