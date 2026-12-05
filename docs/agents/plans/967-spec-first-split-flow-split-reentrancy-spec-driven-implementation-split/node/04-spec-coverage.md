# spec-coverage command

Relies on: [reentrancy.md#coverage](../../../specs/spec-first-split-flow/reentrancy.md#coverage), [guard.md](../../../specs/spec-first-split-flow/guard.md).

Add `core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecCoverage.js` (native-only, `context: 'repo'`), with the subcommands `units`, `cover`, `waive`, `uncover`, `check`, `table` and `resolve`, and the outputs exactly as in [plan.md](../plan.md#spec_coveragesh-repo_path-id-subcommand-native-arcanum-split-issue-spec-coverage). Every subcommand except `resolve` requires a `spec_driven` manifest with a hub (exit 2 otherwise).

- **units:** read the recorded hub file. The path comes from the manifest, which was validated by `SpecHubPointer` when it was recorded. Parse it with `SpecHubMetadata` and print the `UNIT=` lines, then the `DROP=` lines.
- **cover, waive, uncover:**
  - Validate the unit against `units`.
  - A waive reason must be non-blank after trimming.
  - A cover title must be non-blank and contain no `|` or newline, because it lands in a Markdown table cell.
- **check:** compares the units with `coverage`. A unit counts when it has a non-blank `title` or `waived`.
- **table:**
  - Render the section in `reentrancy.md`'s exact shape, in fold-map order.
  - The parent draft path must be inside `docs/agents/issues/` and named `<id>-*.md`.
  - If a `## Coverage` section exists, replace it up to the next `##` heading. Otherwise append it at the end of the body.
  - Idempotent.
- **resolve:**
  - Map each `<draft>:<id>` pair to the draft's H1 title (`# Issue: <title>` or `# <title>`), then fetch the live parent body.
  - In the `## Coverage` section only, replace each exact title cell with `#<id>`.
  - Run `SpecPushGuard.check(current, next)` and `updateIssue`. Any failure prints `STATUS=failed` and `ERROR=` with exit 0.
  - A body with no `## Coverage` section prints `STATUS=failed` and `ERROR=no Coverage section`.

Specs, in `ArcanumSplitIssueSpecCoverage_spec.js`:
- units from the fixture hub, `drop` rows excluded;
- an unknown unit;
- a blank waive reason;
- a title with `|`;
- check with gaps, and once all are covered or waived;
- the table on a fresh draft, and the replace on a re-run, with no duplicate section;
- resolve replaces only cells in the Coverage section and leaves a same title elsewhere in the body untouched;
- resolve keeps the pointer through the guard;
- resolve when `updateIssue` fails (exit 0, `STATUS=failed`).

## Files to Change
- `core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecCoverage.js` — new command.
- `core/spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecCoverage_spec.js` — new.
