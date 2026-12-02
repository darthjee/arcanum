# Skill-writer Plan: Spec-first split flow: split flow config keys and checklist wording

Main plan: [plan.md](plan.md)

## Shared contracts

Writes the C4 bullet ([plan.md](plan.md#shared-contracts)) into `next/003.instructions.md`'s "The Specs bullet" block, byte-identical to the native seed (node). `core/spec/bin/migrationsSplitChecklistSpecs_spec.js` enforces this. Refers to the C1 key names in prose.

## Implementation Steps

### Step 1 — Amend `next/003` in place

`next/003` is unreleased: 2.4.0 is the latest tag and it is not under `repos/2.4.0/`, so it is edited, not superseded.
- In `arcanum/migrations/repos/next/003.instructions.md`, replace the fenced bullet under "The Specs bullet" with C4. Step 2's "already has a concern about specs" check stays as is: existing repositories keep their own wording.
- In `arcanum/migrations/repos/next/003.md`, reword the summary. The concern guides which spec flow the split's built-in question picks; the checklist cannot opt out; opting out is `arcanum-split-issue.ask_spec_flow: false`. Drop the "worth its own write-the-spec sub-issue" framing.
- No migration may write either key.

### Step 2 — `/init-claude` note and the spec correction

- In `init-claude/setup_arcanum_split_issue.md`, add a short note before the customisation dialogue. The Specs item is guidance only: `/arcanum-split-issue` always asks the spec-flow question, and only the config keys `arcanum-split-issue.spec_flow` / `arcanum-split-issue.ask_spec_flow` (`arcanum config setup split`) set its default or skip it. Removing the Specs item does not opt out.
- In `docs/agents/specs/spec-first-split-flow/migration.md` ("No migration for the flow itself"), replace "the matching `/init-claude` seed (`init-claude/setup_arcanum_split_issue.md`)". The bullet is seeded by `core/lib/commands/init-claude/InitClaudeSetupDocsStructure.js` and `init-claude/scripts/setup_docs_structure_shell.sh`; `setup_arcanum_split_issue.md` only carries the opt-out note. Also check `docs/agents/specs/spec-first-split-flow/testing.md` and `acceptance.md` for the same stale path.

## Files to Change

- `arcanum/migrations/repos/next/003.instructions.md` — the C4 bullet.
- `arcanum/migrations/repos/next/003.md` — summary wording.
- `init-claude/setup_arcanum_split_issue.md` — opt-out note.
- `docs/agents/specs/spec-first-split-flow/migration.md` (and any sibling with the same stale path) — seed path correction.

## Notes

- Timing: this must merge before the 2.5.0 bump. Otherwise the old text ships and must be replaced by a follow-up migration (`migration.md#timing-constraint`).
