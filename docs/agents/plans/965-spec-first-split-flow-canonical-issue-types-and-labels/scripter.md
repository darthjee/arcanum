# Scripter Plan: Spec-first split flow: canonical issue types and labels

Main plan: [plan.md](plan.md)

## Shared contracts

You produce the bash side of the contract in [plan.md](plan.md#shared-contracts):
- `arcanum/_lib/spec_type_labels.sh`, with `SPEC_TYPE_LABEL_PAIRS` (five `"<name>:<colour>"` strings in the table order) and `_is_spec_type_label <name>` (case-insensitive; exit 0 or 1; no output).
- The labels exactly as in the table: `Spec Generation:055961`, `Spec Enhancement:0e7c86`, `Spec Split:1a9aa6`, `Spec Implementation:5fc4cf`, `Spec Fold:a5e3e9`.

You can rely on node to:
- write the parity spec that checks your list against `SpecTypeLabels.TYPES`;
- write the specs that run your migrations and `spawn_issue_shell.sh` under `fakeGhBin`.

## Steps

- [01 — Bash type-label list](scripter/01-shell-registry.md)
- [02 — Strip type labels in the bash spawn path](scripter/02-spawn-strip.md)
- [03 — Seed the labels in init-claude defaults](scripter/03-label-config-defaults.md)
- [04 — next/ migrations for existing repos](scripter/04-migrations.md)

## CI Checks
- `core`: `make core-check`. It runs the jasmine specs that exercise these bash files (parity, bash strip, migrations) and lint.
- Run `shellcheck` on every new or changed `.sh` file.

## Notes
- The issue's "Migration" section says the `repo` migration "edits a case-insensitive match to the canonical name and colour". Its "Edge cases" section says an existing label is "reused as is, never recoloured or renamed". This plan follows the edge-case rule and the newer `Epic` precedent (`1.2.0/001`): create only, never edit.
- Do not add the five labels to `arcanum/_lib/tags.sh`. They are not pipeline tags.
