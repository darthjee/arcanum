# Migration

Hub: [specs.md](specs.md)

## Approach

**Rationale:**

- Consumer repositories carry their own split-question template, and merging text into it is fragile.
- So the question and its branching live in the versioned skill, and the repository template is guidance only. Opting out is the `arcanum-split-issue.ask_spec_flow` config key (see [interaction.md](interaction.md#config-keys)).
- An unmigrated repository still gets the question, because the skill asks by default and the config keys' defaults live in the config registry. No repository file has to be written for the flow to work.

## No migration for the flow itself

The specs migrations that were pending when this spec was written shipped in 2.5.0, so they are followed up rather than edited:

- **The Specs bullet gets a follow-up instructions migration, `next/001`.** `2.5.0/003` shipped with the earlier wording and stays untouched. The new bullet, seeded by `core/lib/commands/init-claude/InitClaudeSetupDocsStructure.js` and `init-claude/scripts/setup_docs_structure_shell.sh`, describes the repository checklist as guidance only for the skill's built-in three-flow question, and points repositories that want to opt out to `arcanum-split-issue.ask_spec_flow: false`. `next/001` replaces only the wording 2.5.0 shipped. `init-claude/setup_arcanum_split_issue.md` only carries the opt-out note.
- **`2.5.0/001.sh`** copies `init-claude/templates/specs.md` byte for byte, so the specs contract as released reaches new consumers through it.
- **Repositories that already have `docs/agents/specs.md`.** `2.5.0/001` leaves those untouched, so they get one idempotent instructions migration under `next/`, created with `arcanum/migrations/generate_next.sh --type instructions`. It inserts the `## Pipeline specs` block before `## Active specs`, or appends it when that heading is missing, without rewriting the rest. The `^## Pipeline specs$` heading is its marker: the migration is a no-op when the heading is present, as it is when the file came from `2.5.0/001`. It likely also has to insert the directory-form hub lines (the `<topic>/specs.md` bullet under Writing specs, its file-layout line, and "The hub is either `<topic>.md` or `<topic>/specs.md` …"), which older copies lack.

Also:

- Neither config key is written into `.claude/configuration/arcanum-repo-config.json`.
- There is no backfill: an issue without a pointer stays without one.

## Release

No breaking change, because Flow C stays the default and keeps today's behaviour.

## Timing constraint

- The contract-template change and the checklist-seed change were meant to land before the 2.5.0 bump.
- The contract-template change made it. The checklist-seed change slipped, so `2.5.0/003` shipped with the old text. It is replaced by a follow-up migration in the next version, not edited.
- The same rule applies to any other released migration text: follow it up, never edit it.
