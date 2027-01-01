# skill-writer Plan: Unify the "Needs Input" label into "Question"

Main plan: [plan.md](plan.md)

## Shared contracts

The label is now `Question`, tag `question`. `needs_input` no longer exists. `Question` also blocks a rewrite and is removed on enqueue, whoever applied it.

## Implementation Steps

### Step 1 — Update the skill files
Replace the label and tag name. Do not rename `OUTCOME=needs-input`, `flag_needs_input.md` or the "needs input" wording in run summaries.

## Files to Change
- `auto-fix-all/SKILL.md` (frontmatter description, Step 4 summary note)
- `auto-fix-all/steps/flag_needs_input.md` (label, `add-tag ... question`)
- `auto-fix-all/steps/run_stages.md` (only if it names the label)
- `auto-rewrite-issue/steps/run.md` (blocking labels and example)
- `auto-enhance-issue/steps/run.md`, `auto-discuss-issue/steps/run.md`
