# Scripter Plan: Spec-first split flow: per-repo migration for existing docs/agents/specs.md

Main plan: [plan.md](plan.md)

## Shared contracts

Produce the three files exactly as [plan.md](plan.md#shared-contracts) describes. In short:
- manifest entry `004`: `type: "instructions"`, `skippable: true`, `applies_to: "repo"`;
- `004.instructions.md` quotes the four pieces under the headings `## The Pipeline specs block`, `## The directory-form bullet`, `## The file-layout line`, `## The hub sentence`, in that order, each in a ```` ```markdown ```` fence (four backticks for the Pipeline specs block), with content copied byte for byte from `init-claude/templates/specs.md`.

## Implementation Steps

### Step 1 — Scaffold the entry and fix its scope
Run `arcanum/migrations/generate_next.sh --type instructions` from the repo root. It should print `004` and append the entry to `arcanum/migrations/repos/next/migrations.json`. The generator defaults to `"applies_to": "local"`; change that entry to `"repo"`, because `docs/agents/specs.md` is committed and shared by every clone. Leave entries `001`–`003` untouched.

### Step 2 — Write `004.md` and `004.instructions.md`
**`004.md`** (user-facing, shown at the `[R]un/[S]kip/[C]hat` prompt), modelled on `next/001.md`. Title it `# Migration 004 (next) — add the pipeline specs contract to an existing specs index`. In one paragraph, say that it:
- adds the `## Pipeline specs` section and the directory-form hub lines to a `docs/agents/specs.md` that predates them;
- never rewrites, rewords or reorders existing content;
- does nothing when the file is missing (`2.5.0/001` creates it) or already has every piece, as any file from `2.5.0/001` does;
- writes no config;
- is safe to skip or re-run.

**`004.instructions.md`** (AI-facing), modelled on `next/001.instructions.md`, with numbered steps:

1. If `docs/agents/specs.md` does not exist at the target repo root, change nothing and mark the entry complete.
2. Read the file. Check each of the four pieces below **independently**. A piece counts as present when its exact text is there, or when the file clearly says the same thing in its own words; never add a second copy.
3. **Pipeline specs block:** present when a line matches `^## Pipeline specs$`. If absent, insert the quoted block immediately before the `## Active specs` heading, separated by one blank line on each side. If there is no `## Active specs` heading, append it at the end of the file after one blank line.
4. **Directory-form bullet:** under `## Writing specs`, insert the quoted bullet right after the bullet starting "A growing spec is split into"; if that bullet is absent, add it at the end of that section's bullet list. If there is no `## Writing specs` section, skip this piece.
5. **File-layout line:** inside the fenced block under `## File layout`, insert the quoted line right after the line for `docs/agents/specs/<topic>.md`, or as the block's first line if that line is absent. If there is no fenced block under `## File layout`, skip this piece.
6. **Hub sentence:** insert the quoted sentence as its own paragraph immediately after the closing fence of that `## File layout` block, with one blank line before and after. Skip it when that block is absent.
7. Never create a missing section, never reword, reorder or remove any existing line, and never touch any other file. Save the file.

Close with the four quoted pieces, under the exact `##` headings from the shared contract, each in its fence. For the Pipeline specs block, copy the template from `## Pipeline specs` up to, but not including, `## Active specs`, with trailing blank lines trimmed. Copy the text from `init-claude/templates/specs.md`, never retype it.

Check the result by hand:
- Apply the instructions mentally (or on a scratch copy) to `git show 7479875:init-claude/templates/specs.md`. The result should equal the current `init-claude/templates/specs.md`.
- Confirm that the current template triggers no change.

## Files to Change
- `arcanum/migrations/repos/next/migrations.json` — append entry `004` (`applies_to: "repo"`).
- `arcanum/migrations/repos/next/004.md` — new; user-facing description.
- `arcanum/migrations/repos/next/004.instructions.md` — new; AI-facing steps plus the four quoted pieces.

## Notes
- Do not edit any released migration (`2.5.0/*`) or the template; released migration text is followed up, never edited.
- Quoting a fenced block inside a fenced block: use the four-backtick outer fence for the Pipeline specs block, or the instructions will render broken.
