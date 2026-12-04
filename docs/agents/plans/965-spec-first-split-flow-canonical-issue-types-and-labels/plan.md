# Plan: Spec-first split flow: canonical issue types and labels

Issue: [965-spec-first-split-flow-canonical-issue-types-and-labels.md](../../issues/965-spec-first-split-flow-canonical-issue-types-and-labels.md)

## Overview
This plan names the five permanent spec-type labels (`Spec Generation`, `Spec Enhancement`, `Spec Split`, `Spec Implementation`, `Spec Fold`) and gives them one source of truth in Node, `SpecTypeLabels.js`, with a matching list on the bash side. It adds an idempotent helper that applies a type label and creates it when missing; #960 will call it. Both versions of the sub-issue creation code (Node and bash) stop copying type labels onto sub-issues. `/init-claude` seeds the labels in new repositories, and new `next/` migrations add them to existing repositories. Nothing applies the labels during a split yet (that is #960), and no existing issue is relabelled.

## Agents involved

- [node](node.md): the `SpecTypeLabels` registry, the applier, the Node strip in `LabelApplicator`, every jasmine spec (including the bash parity and migration specs), and the docs.
- [scripter](scripter.md): the bash list `arcanum/_lib/spec_type_labels.sh`, the strip in `spawn_issue_shell.sh`, the `label_config.sh` defaults, and the two `next/` migrations.

Order: scripter and node can work in parallel. The node specs that run bash files (parity, bash strip, migrations) need the scripter's files to exist before they pass.

## Shared contracts

**Canonical table.** Node and bash hold these exact values, in this order:

| Type key | Label name | Colour |
| --- | --- | --- |
| `generation` | `Spec Generation` | `055961` |
| `enhancement` | `Spec Enhancement` | `0e7c86` |
| `implementation_split` | `Spec Split` | `1a9aa6` |
| `implementation` | `Spec Implementation` | `5fc4cf` |
| `fold` | `Spec Fold` | `a5e3e9` |

**Bash list:** `arcanum/_lib/spec_type_labels.sh`. It is sourced, never executed, and defines:
- `SPEC_TYPE_LABEL_PAIRS`: a bash array of `"<name>:<colour>"` strings in the table order (e.g. `"Spec Generation:055961"`). This matches the `label_config.sh` pair format, so the migrations and `DEFAULT_LABEL_PAIRS` can reuse it.
- `_is_spec_type_label <name>`: returns 0 when `<name>` matches one of the five names, ignoring case; returns 1 otherwise. It prints nothing.

**Node registry:** `core/lib/utils/spec-hub/SpecTypeLabels.js`, default export class `SpecTypeLabels` with static members:
- `SpecTypeLabels.TYPES`: a frozen array of `{ type, name, color }` in the table order.
- `SpecTypeLabels.labelFor(type)` → the label name. Throws on an unknown type key.
- `SpecTypeLabels.colorFor(type)` → the six-character hex colour, without `#`.
- `SpecTypeLabels.isTypeLabel(name)` → boolean; ignores case and surrounding whitespace.
- `SpecTypeLabels.typesOf(labels)` → the type keys, in table order, for every label in `labels` (an array of names) that is a type label. Returns an empty array when there are none.

**Parity:** a node spec sources `spec_type_labels.sh` and asserts that `SPEC_TYPE_LABEL_PAIRS` equals the `name:color` pairs from `SpecTypeLabels.TYPES`, in order.

**Not inherited:** both spawn paths drop every label for which `isTypeLabel` / `_is_spec_type_label` is true. They do this in addition to dropping pipeline tags. `Spawned` is still added. The five labels are **not** added to `Tags.js` / `tags.sh`.

**Migrations** (from `arcanum/migrations/generate_next.sh --type script`), following `1.2.0/001` + `002` (`Epic`):
- `repo` migration: for each pair, create the GitHub label with `gh label create` only when no existing label matches it ignoring case. It never edits or recolours an existing label, which matches the issue's edge-case rule "reused as is, never recoloured or renamed".
- `local` migration: upsert each pair into `.claude/state/init-claude-config.json` through `init-claude/scripts/write_label_config.sh add` when that file exists. An existing entry with the same name, ignoring case, is left untouched.
- Both are `skippable: true`, idempotent and silent (no `/dev/tty` prompt).
