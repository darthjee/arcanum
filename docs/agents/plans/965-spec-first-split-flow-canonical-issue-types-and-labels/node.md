# Node Plan: Spec-first split flow: canonical issue types and labels

Main plan: [plan.md](plan.md)

## Shared contracts

You produce the Node side of the contract in [plan.md](plan.md#shared-contracts):
- `core/lib/utils/spec-hub/SpecTypeLabels.js`, with static `TYPES`, `labelFor`, `colorFor`, `isTypeLabel` and `typesOf`, holding the exact table values:
  - `generation` → `Spec Generation`, colour `055961`;
  - `enhancement` → `Spec Enhancement`, colour `0e7c86`;
  - `implementation_split` → `Spec Split`, colour `1a9aa6`;
  - `implementation` → `Spec Implementation`, colour `5fc4cf`;
  - `fold` → `Spec Fold`, colour `a5e3e9`.

You can rely on scripter to produce:
- `arcanum/_lib/spec_type_labels.sh`, with `SPEC_TYPE_LABEL_PAIRS` and `_is_spec_type_label`;
- the type-label strip in `spawn_issue_shell.sh`;
- the five pairs in `DEFAULT_LABEL_PAIRS`;
- the two `next/` script migrations: `repo` (create only) and `local` (config upsert).

## Steps

- [01 — SpecTypeLabels registry](node/01-registry.md)
- [02 — Type-label applier](node/02-applier.md)
- [03 — Strip type labels in LabelApplicator](node/03-label-applicator-strip.md)
- [04 — Bash parity, bash strip and migration specs](node/04-shell-and-migration-specs.md)
- [05 — Documentation](node/05-docs.md)

## CI Checks
- `core`: `make core-check` (`yarn lint` + `yarn test` in `core/`).

## Notes
- Do not touch `core/lib/utils/issue/Tags.js`. The type labels are not pipeline tags, and `Tags_spec.js` must stay unchanged.
- Do not wire the applier into the split's push. That is #960. This issue only provides the applier and its specs.
- No network in specs: use `fakeGhBin` and injected `execFileAsync`, as the existing specs do.
