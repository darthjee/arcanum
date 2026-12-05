# Plan: Spec-first split flow: per-repo migration for existing docs/agents/specs.md

Issue: [969-spec-first-split-flow-per-repo-migration-for-existing-docs-agents-specs-md.md](../../issues/969-spec-first-split-flow-per-repo-migration-for-existing-docs-agents-specs-md.md)

## Overview
Add one pending `instructions` migration, `arcanum/migrations/repos/next/004`, that brings an existing `docs/agents/specs.md` that predates the pipeline specs contract (#957) up to date. It inserts four pieces, each checked on its own: the `## Pipeline specs` block, the directory-form bullet, the file-layout line and the hub sentence. Nothing else in the file is touched. A `core/spec/bin/` spec guards the manifest entry and keeps the text quoted in the instructions in sync with `init-claude/templates/specs.md`.

## Agents involved

- [scripter](scripter.md)
- [node](node.md)

## Shared contracts

**Files (scripter produces, node reads):**
- `arcanum/migrations/repos/next/migrations.json` gains, as its last element:
  `{"id": "004", "type": "instructions", "description_file": "004.md", "instructions_file": "004.instructions.md", "skippable": true, "applies_to": "repo"}`
- `arcanum/migrations/repos/next/004.md` is the user-facing description and starts with `# Migration 004 (next) — `.
- `arcanum/migrations/repos/next/004.instructions.md` holds the AI-facing steps.

**Quoted pieces in `004.instructions.md`:** each of the four pieces appears in its own fenced ```` ```markdown ```` block, under a `##` heading with exactly these names, in this order:

1. `## The Pipeline specs block`: the template's lines from `## Pipeline specs` up to, but not including, `## Active specs`, with trailing blank lines trimmed.
2. `## The directory-form bullet`: the single line `- A spec may instead start as a topic directory whose entry point is `docs/agents/specs/<topic>/specs.md`, with its parts in the same directory.`
3. `## The file-layout line`: the single line `docs/agents/specs/<topic>/specs.md    # topic hub in directory form; its parts sit beside it`
4. `## The hub sentence`: the single line ``The hub is either `<topic>.md` or `<topic>/specs.md`, and only the hub is listed in the index.``

Because the Pipeline specs block itself contains a fenced block (the hub-field and fold-map examples), the outer fence for piece 1 uses **four** backticks (```` ````markdown ````), and the closing fence also uses four. Pieces 2–4 use the normal three-backtick fence. Each quoted block's content must appear byte for byte in `init-claude/templates/specs.md`; this is what node's drift guard asserts.

## Notes
- Order: scripter first (the files), then node (the spec reads them).
- The spec must cite the pending migration by full string literal path (`'arcanum/migrations/repos/next/004.instructions.md'`) so `scripts/bump-version.sh` rewrites it on release, and must never build `repos` + `next` from separate arguments (`migrationSpecReferences_spec.js` forbids it).
- `docs/agents/specs.md` in this repo already has every piece, so applying the migration here is a no-op; no repo doc changes are needed.
