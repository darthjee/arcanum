# Issue: Spec-first split flow: per-repo migration for existing docs/agents/specs.md

**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)
**Implements:** [migration.md#no-migration-for-the-flow-itself](docs/agents/specs/spec-first-split-flow/migration.md#no-migration-for-the-flow-itself)
**Release:** ships in the next release after 2.5.0, as a `next/` entry. The original "must merge before the 2.5.0 bump" constraint is moot, because 2.5.0 has shipped.

## Description
Part of #945, the implementation split of the spec-first split flow (epic #938). The linked spec sections are the source of truth: the spec wins on technical detail, this issue on scope.

One idempotent instructions migration, `arcanum/migrations/repos/next/004`, created with `arcanum/migrations/generate_next.sh --type instructions`, for repositories that already have a `docs/agents/specs.md` that predates the pipeline specs contract. It adds the missing contract pieces without rewriting the rest of the file. The `next/001` checklist wording and the `/init-claude` seed belong to item 3a (#959).

Likely agents: scripter.

**Dependencies**
- **Blocked by:** #957 (spec contract in docs/agents/specs.md, merged); #959 (split flow config keys and checklist wording, merged).
- **Blocks:** #946 (fold).

## Problem
`2.5.0/001` copies `init-claude/templates/specs.md` only when `docs/agents/specs.md` is missing, and leaves an existing file untouched. Both the canonical template (#932) and the pipeline specs contract (#957) landed before the 2.5.0 tag, so every file created by `2.5.0/001` already carries the contract. The files that lack it are:

- hand-written `docs/agents/specs.md` files, which `2.5.0/001` deliberately left untouched;
- files created by git-clone installs that ran `/init-claude` from `main` between #932 and #957.

Those files never learn the `## Pipeline specs` contract or the directory-form hub layout that the pipeline skills rely on.

## Expected Behavior
- `next/004` exists as an `instructions` entry with `applies_to: "repo"` and `skippable: true`, and its `004.md` describes it for the user.
- On a pre-#957 `specs.md`, it adds the `## Pipeline specs` block before `## Active specs` (or at the end of the file) and the three directory-form hub lines, without changing anything else.
- It is a no-op on a file from `2.5.0/001`, on a missing file, and on a second run.
- The quoted text is kept in sync with `init-claude/templates/specs.md` by a spec.

## Solution
### What it inserts
Four pieces, each checked and inserted independently, each idempotent on its own exact text:

1. **The `## Pipeline specs` block** (the heading and its `### Hub fields`, `### Fold map`, `### Lifecycle` and `### Status` subsections). Marker: a line matching `^## Pipeline specs$`. Inserted immediately before `## Active specs`, or appended at the end of the file when that heading is missing.
2. **The directory-form bullet** under `## Writing specs`: ``- A spec may instead start as a topic directory whose entry point is `docs/agents/specs/<topic>/specs.md`, with its parts in the same directory.`` Placed after the "A growing spec is split into …" bullet when present, otherwise at the end of the bullet list. Skipped when `## Writing specs` is absent; the migration never creates that section.
3. **The file-layout line** `docs/agents/specs/<topic>/specs.md    # topic hub in directory form; its parts sit beside it`, inside the `## File layout` code block, after the `<topic>.md` line. Skipped when that block is absent.
4. **The hub sentence** ``The hub is either `<topic>.md` or `<topic>/specs.md`, and only the hub is listed in the index.``, as its own paragraph right after the `## File layout` code block. Skipped when that block is absent.

The text to insert is **quoted byte for byte inside `004.instructions.md`**, frozen at the template's current wording. It is not read from the live template at run time, because released migration text is never edited (see `migration.md`, "Timing constraint"), and a later template change must not silently change what an old migration does.

### Manifest entry
`{"id": "004", "type": "instructions", "description_file": "004.md", "instructions_file": "004.instructions.md", "skippable": true, "applies_to": "repo"}`. `generate_next.sh` defaults to `"local"`, so the entry must be changed to `"repo"`: the file is committed and shared by every clone.

### Scope boundaries
- In scope: `docs/agents/specs.md` only.
- Out of scope: creating `docs/agents/specs.md` when it is missing (that's `2.5.0/001`, so this migration is a no-op); rewriting, reordering or rewording any existing content, including a hand-written `## Lifecycle`; touching `docs/agents/specs/` or any hub; writing any config key; backfilling pointers.

### Edge cases
- `docs/agents/specs.md` missing → no-op, and the migration is marked complete.
- File from `2.5.0/001`, or this repository's own file → all four pieces are present, so it's a no-op.
- `## Pipeline specs` present but the directory-form lines missing → only the missing lines are inserted. This refines the spec's "no-op when the heading is present", which still holds for every template-derived file.
- `## Active specs` missing → the block is appended at the end of the file.
- A piece present with slightly different wording (for example, a reworded directory-form bullet) → treated as present when it clearly says the same thing, so it's never duplicated.
- Run twice → the second run is a no-op.

### Alternatives considered
- **A `script` migration instead of `instructions`.** Rejected: hand-written files vary in shape, and placing text in them takes judgment.
- **Overwriting the file with the template.** Rejected: it destroys the `## Active specs` rows and any local wording.
- **Dropping the migration**, since released installs already have the contract. Rejected: hand-written index files would never learn the contract that the pipeline skills rely on.

### Testing strategy
A `core/spec/bin/` spec, modelled on `migrationsSplitChecklistSpecs_spec.js` and `core/spec/release/specsContractTemplate_spec.js`, that:
- checks that each of the four quoted pieces in `004.instructions.md` appears byte for byte in `init-claude/templates/specs.md` (sync guard);
- checks that the `next/migrations.json` entry for `004` has `type: "instructions"`, `applies_to: "repo"` and `skippable: true`.

The AI-driven insertion itself isn't unit-testable; it is verified by hand against a pre-#957 template copy (`git show 7479875:init-claude/templates/specs.md`), a template-derived copy (no-op), and a file without `## Active specs`.

### Other considerations
- **Backward compatibility:** purely additive text in one documentation file. Unmigrated repositories keep working, because the pipeline skills read hubs, not the index's contract prose.
- **Performance & security:** none; this is a local documentation edit.
- **Script-driven interaction:** none beyond the standard `arcanum-migrate` `[R]un/[S]kip/[C]hat` hand-off; there is no new `/dev/tty` script.
- **New root-level folder:** none.

## Benefits
Repositories whose `docs/agents/specs.md` predates the pipeline specs contract catch up to it without losing their own content, so the spec-first split flow works the same way everywhere before the fold (#946) moves the spec into permanent docs.
