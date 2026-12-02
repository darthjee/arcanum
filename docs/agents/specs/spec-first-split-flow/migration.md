# Migration

Hub: [specs.md](specs.md)

## Approach

**Rationale:**

- Consumer repositories carry their own split-question template, and merging text into it is fragile.
- So the question and its branching live in the versioned skill, and the repository template is guidance only. Opting out is the `arcanum-split-issue.ask_spec_flow` config key (see [interaction.md](interaction.md#config-keys)).
- An unmigrated repository still gets the question, because the skill asks by default and the config keys' defaults live in the config registry. No repository file has to be written for the flow to work.

## No migration for the flow itself

The pending specs migrations in `arcanum/migrations/repos/next/` are reshaped instead:

- **`next/003.instructions.md` is amended in place.** It is unreleased. Its Specs bullet, and the matching `/init-claude` seed (`init-claude/setup_arcanum_split_issue.md`), describe the repository checklist as guidance only for the skill's built-in three-flow question, and point repositories that want to opt out to `arcanum-split-issue.ask_spec_flow: false`.
- **`next/001.sh`** copies `init-claude/templates/specs.md` byte for byte, so the amended specs contract reaches new consumers through it.
- **Repositories that already have `docs/agents/specs.md`.** `next/001` leaves those untouched, so they get one idempotent instructions migration under `next/`, created with `arcanum/migrations/generate_next.sh --type instructions`. It inserts the `## Pipeline specs` block before `## Active specs`, or appends it when that heading is missing, without rewriting the rest. The `^## Pipeline specs$` heading is its marker: the migration is a no-op when the heading is present, as it is when the file came from `next/001`. It likely also has to insert the directory-form hub lines (the `<topic>/specs.md` bullet under Writing specs, its file-layout line, and "The hub is either `<topic>.md` or `<topic>/specs.md` …"), which older copies lack.

Also:

- Neither config key is written into `.claude/configuration/arcanum-repo-config.json`.
- There is no backfill: an issue without a pointer stays without one.

## Release

A minor bump (2.5.0), with no breaking change, because Flow C stays the default and keeps today's behaviour.

## Timing constraint

- The contract-template change and the checklist-seed change must land before the 2.5.0 bump.
- If either slips, `next/001` and `next/003` will already have shipped with the old text. Each must then be replaced by a follow-up migration in the next version, not edited.
