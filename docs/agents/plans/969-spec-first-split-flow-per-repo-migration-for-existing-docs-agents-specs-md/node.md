# Node Plan: Spec-first split flow: per-repo migration for existing docs/agents/specs.md

Main plan: [plan.md](plan.md)

## Shared contracts

Relies on scripter producing, as [plan.md](plan.md#shared-contracts) describes:
- entry `004` in `arcanum/migrations/repos/next/migrations.json`, equal to `{"id": "004", "type": "instructions", "description_file": "004.md", "instructions_file": "004.instructions.md", "skippable": true, "applies_to": "repo"}`;
- `004.md`, starting with `# Migration 004 (next) — `;
- `004.instructions.md`, with the four quoted pieces under `## The Pipeline specs block`, `## The directory-form bullet`, `## The file-layout line`, `## The hub sentence`. Each is the content of the first fenced block after its heading; piece 1 uses a four-backtick fence.

## Implementation Steps

### Step 1 — Add the contract spec
Create `core/spec/bin/migrationsSpecsContract_spec.js`, modelled on `core/spec/bin/migrationsSplitChecklistSpecs_spec.js` (structure, JSDoc helpers, header comment). Header comment: contract spec for the pending instructions migration that adds the pipeline specs contract to an existing `docs/agents/specs.md` (issue #969); the path is one full string literal so `scripts/bump-version.sh` can rewrite it on release; it is not a parity spec.

Constants:
- `INSTRUCTIONS = path.join(REPO_ROOT, 'arcanum/migrations/repos/next/004.instructions.md')`, as one full literal;
- `DESCRIPTION` and `MANIFEST` derived from `path.dirname(INSTRUCTIONS)`;
- `TEMPLATE = path.join(REPO_ROOT, 'init-claude/templates/specs.md')`.

Never pass `'repos'` and `'next'` as separate arguments (`migrationSpecReferences_spec.js`).

Add a helper `quotedPiece(contents, heading)`. It finds the line equal to `heading`, then the first following fence line (a run of three or more backticks, optionally followed by `markdown`), and returns the lines up to the matching closing fence (the same number of backticks, alone on its line), joined with `\n`.

Examples:
- declares a skippable, repo-scoped instructions entry `004` (`toEqual` the whole entry), and both referenced files exist;
- the description starts with `# Migration 004 (next) — `;
- for each of the four headings, the quoted piece is non-empty and `template.includes(piece)` is true (the drift guard);
- the Pipeline specs piece starts with `## Pipeline specs` and does not contain `## Active specs`;
- the template has exactly one line equal to `## Pipeline specs`, so the migration's marker is unambiguous.

### Step 2 — Run lint and tests
Run `make core-lint` and `make core-test` (or `yarn lint` / `yarn test` inside `core/`), and fix anything they report.

## Files to Change
- `core/spec/bin/migrationsSpecsContract_spec.js` — new contract and drift-guard spec for `next/004`.

## CI Checks
- `core`: `make core-test` and `make core-lint` (CircleCI core jobs).

## Notes
- The insertion itself is AI-driven, so it isn't tested here; only the manifest, the description and the quoted text are.
- If scripter's heading names or fence widths differ from the shared contract, align them with scripter rather than loosening the parser.
