# Plan: Spec-first split flow: fold the spec into docs/agents and remove it

Issue: [946-spec-first-split-flow-fold-the-spec-into-docs-agents-and-remove-it.md](../../issues/946-spec-first-split-flow-fold-the-spec-into-docs-agents-and-remove-it.md)

## Overview

Fold the spec-first split flow spec (`docs/agents/specs/spec-first-split-flow/`) into permanent `docs/agents` documentation, following its `## Fold map`:

- The runtime contract goes into `docs/agents/architecture/spec-pipeline.md`.
- The lifecycle and the three flows go into `docs/agents/flow.md`.
- The end of the pipeline-spec lifecycle goes into `docs/agents/specs.md`.

Where the spec and the merged code disagree, write what the code does. Then re-point every code comment, shell header, doc link and template that names a spec part file to its new home. Remove the spec directory and its index row last.

**Prerequisite:** #990 must be merged first. Until then `spec_fold_check` refuses the fold (`Status is Ready; only Implementing can be folded`). Each specialist edits only comments and doc links, so the work runs in one PR. The architect starts first, because the other agents point at the anchors it creates.

## Agents involved

- [architect](architect.md): the fold itself (all of `docs/agents/`), the removal, and the preflight and post-fold verification.
- [node](node.md): re-point the JSDoc header comments in `core/lib/`.
- [scripter](scripter.md): re-point the header comments in `arcanum/_lib/` and `arcanum-split-issue/scripts/`.
- [skill-writer](skill-writer.md): re-point `arcanum-split-issue/templates/fold.tmpl.md`.

## Shared contracts

### Destination anchors

The architect creates these headings. Every re-pointed reference uses exactly these paths and anchors.

`docs/agents/architecture/spec-pipeline.md`:

| Heading | Anchor | Folded from |
| --- | --- | --- |
| `## Issue-to-spec pointer` | `#issue-to-spec-pointer` | `pointer.md` |
| `## Resolver` | `#resolver` | `resolver.md` |
| `### Git evidence for missing` | `#git-evidence-for-missing` | `resolver.md#git-evidence-for-missing` |
| `### Restore semantics` | `#restore-semantics` | `resolver.md#restore-semantics` |
| `## Spec dialogue` | `#spec-dialogue` | `dialogue.md` |
| `## The resolver dialogue` | `#the-resolver-dialogue` | `interaction.md`: The resolver dialogue |
| `## Push guard` | `#push-guard` | `guard.md` |
| `## Blocked-by ordering` | `#blocked-by-ordering` | `ordering.md` |
| `## Split reentrancy` | `#split-reentrancy` | `reentrancy.md` |
| `### Coverage` | `#coverage` | `reentrancy.md#coverage` |
| `## The split's flow question` | `#the-splits-flow-question` | `interaction.md`: Flow choice persistence, The split's flow question |
| `## Fold` | `#fold` | `fold.md` (procedure) |
| `### Preflight: spec_fold_check` | `#preflight-spec_fold_check` | `fold.md#preflight-spec_fold_check` |
| `### Post-fold verification` | `#post-fold-verification` | `fold.md#post-fold-verification` |
| `### Provenance footer` | `#provenance-footer` | `fold.md#provenance-footer` |

Two headings must stay unique, so H3 sub-sections such as "Output contract" never appear under two different H2s:

- `### Git evidence for missing` drops the backticks around `missing`.
- `### Preflight: spec_fold_check` keeps the underscore, so its anchor matches.

Each H3 above must be the only heading with that text in the file.

`docs/agents/flow.md`: `## Spec lifecycle and flows` (`#spec-lifecycle-and-flows`), folded from `flows.md`.

### Reference rewrite map

Each old path maps to a new path. `SPM` stands for `docs/agents/architecture/spec-pipeline.md`.

| Old reference | New reference |
| --- | --- |
| `…/pointer.md` | `SPM#issue-to-spec-pointer` |
| `…/resolver.md` | `SPM#resolver` |
| `…/resolver.md#git-evidence-for-missing` | `SPM#git-evidence-for-missing` |
| `…/resolver.md#restore-semantics` | `SPM#restore-semantics` |
| `…/guard.md` | `SPM#push-guard` |
| `…/ordering.md` | `SPM#blocked-by-ordering` |
| `…/reentrancy.md#coverage` | `SPM#coverage` |
| `…/interaction.md` ("Output contract", the split's flow question) | `SPM#the-splits-flow-question` |
| `…/interaction.md` ("The resolver dialogue") or `#the-resolver-dialogue` | `SPM#the-resolver-dialogue` |
| `…/interaction.md#config-keys` | `shared/lib/config/keys.json` plus `SPM#the-splits-flow-question` |
| `…/fold.md` | `SPM#fold` |
| `…/fold.md#post-fold-verification` | `SPM#post-fold-verification` |
| `…/fold.md#provenance-footer` | `SPM#provenance-footer` |

### Rules

- **History stays.** References under `docs/agents/issues/` and `docs/agents/plans/` are not edited.
- **Fixtures stay.** Test fixture strings that use the hub path as sample data are not edited, for example in `core/spec/bin/arcanumSplitIssueSpecFlowDraftEngineDispatch_spec.js` and `core/spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft_spec.js`.
- **Footers keep the hub path.** Provenance footers keep the literal hub path, `` `docs/agents/specs/spec-first-split-flow/specs.md` ``, because the resolver greps for it.
- **Done check.** After the PR, `grep -rn "specs/spec-first-split-flow/" --exclude-dir=node_modules . | grep -v "docs/agents/issues/\|docs/agents/plans/\|core/spec/"` returns only provenance footer lines.
