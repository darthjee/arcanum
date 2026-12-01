# Plan: Spec-first split flow: spec contract in docs/agents/specs.md

Issue: [957-spec-first-split-flow-spec-contract-in-docs-agents-specs-md.md](../../issues/957-spec-first-split-flow-spec-contract-in-docs-agents-specs-md.md)

## Overview
Add a single `## Pipeline specs` section (with `### Hub fields`, `### Fold map`, `### Lifecycle` and `### Status`) to the spec contract in `docs/agents/specs.md`, immediately before `## Active specs`, and bring `init-claude/templates/specs.md` back in sync with it (including the directory-form hub lines #940 added only to the repo copy). A new core spec enforces the sync, the empty template index and the heading structure. Small fixes to the spec-first-split-flow spec (fold Status rule, missing `Key decisions` fold-map row, follow-up migration bullet) and the `folder-structure.md` row land in the same change.

## Agents involved

Execution order matters: the template is a byte copy of the contract, and the spec asserts on both.

- [architect](architect.md) — the contract prose in `docs/agents/specs.md`, the spec-first-split-flow spec fixes, `docs/agents/folder-structure.md`.
- [skill-writer](skill-writer.md) — `init-claude/templates/specs.md`.
- [node](node.md) — `core/spec/release/specsContractTemplate_spec.js`.

## Shared contracts

**Sync boundary.** The "contract prefix" of a file is its content from byte 0 up to and including the newline that ends the first line exactly equal to `| --- | --- | --- |` that follows the line `## Active specs` (the table header `| Spec | Summary | Status |` sits between them, after a blank line). Rules:

1. `docs/agents/specs.md` and `init-claude/templates/specs.md` have byte-identical contract prefixes.
2. The template ends right after its contract prefix: its last line is `| --- | --- | --- |` followed by a single `\n`, with no table rows and no trailing blank line.
3. `docs/agents/specs.md` keeps its table rows after the prefix (unchanged by this issue).

**Heading structure** (in both files, line-anchored, exact text):

- `## Pipeline specs` appears exactly once, before `## Active specs`.
- Between those two headings, the subsections appear in this order: `### Hub fields`, `### Fold map`, `### Lifecycle`, `### Status`.
- Existing `## Writing specs`, `## File layout` and `## Lifecycle` (top-level, the general lifecycle) stay above `## Pipeline specs`, unchanged in wording. Note the spec must not confuse `## Lifecycle` with `### Lifecycle`, nor `### Status` with any other `Status` text.
- `## Active specs` stays the last section.

**Order of work.** architect writes the final `docs/agents/specs.md` first; skill-writer then regenerates the template as that file's contract prefix (copy, not retype); node writes the spec last and runs it against both.
