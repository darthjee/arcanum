# node Plan: Unify the "Needs Input" label into "Question"

Main plan: [plan.md](plan.md)

## Shared contracts

See [plan.md](plan.md#shared-contracts): all of it applies to the native side.

## Implementation Steps

### Step 1 — Native rename and label sync
Remove `'Needs Input'` from `Tags.js`, use `question` in `IssueTagger.js`, `AutoFixAllQueue.js` comments and `REWRITE_BLOCKING_TAGS`, reword the `question` log message, drop the default pair from `LabelConfig.js`, and make `InitClaudeSyncLabels.js` skip a `needs input` entry. Update the related specs, including shell and native parity.

### Step 2 — Migration specs
Add specs for `next/001.sh` and `next/002.sh` (after `scripter` writes them): a repo with GitHub's default `question` label, with neither label, with open and closed issues and PRs to relabel, a partial relabel failure (label kept, non-zero exit), a rerun, local config cases, and a run of all pending migrations starting before 2.8.0. Extend the fake `gh` support if needed. `migrationsNeedsInputLabel_spec.js` covers released migrations and stays unchanged.

## Files to Change
- `core/lib/utils/issue/Tags.js`, `core/lib/utils/issue/IssueTagger.js`
- `core/lib/commands/auto-fix-all/AutoFixAllQueue.js`
- `core/lib/commands/monitor-issues/MonitorIssuesMonitorIssues.js`
- `core/lib/services/LabelConfig.js`
- `core/lib/commands/init-claude/InitClaudeSyncLabels.js`
- `core/spec/`

## CI Checks
- `core`: the test and lint commands of `.circleci/config.yml`
