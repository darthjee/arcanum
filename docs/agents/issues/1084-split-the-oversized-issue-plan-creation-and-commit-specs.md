# Issue: Split the oversized issue plan, creation and commit specs

## Description

Part of #1079. Seven spec files in `core/` covering issue planning, creation and commits are too big.

### Files

Paths are relative to `core/`. Owner: `node`.

| Lines | Path |
| --- | --- |
| 511 | `spec/bin/autoPlanIssueCommitPlanParity_spec.js` |
| 420 | `spec/bin/autoPlanIssueAutoNextParity_spec.js` |
| 389 | `spec/lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan_spec.js` |
| 336 | `spec/lib/commands/auto-fix-issue/AutoFixIssueCommitChange_spec.js` |
| 325 | `spec/bin/autoNewIssueCommitIssueParity_spec.js` |
| 318 | `spec/lib/commands/auto-new-issue/AutoNewIssueCommitIssue_spec.js` |
| 311 | `spec/bin/autoFixIssueCommitChangeParity_spec.js` |

## Problem

The files have 311 to 511 lines. The three commit parity specs repeat almost the same helpers and cases, and so do the three commit command specs.

## Expected Behavior

- Each resulting file is under 300 lines, including the support files this issue creates or grows.
- No production code changes.
- The same test cases still run and pass, with no drop in coverage.

## Solution

- Split them into smaller files.
- Extract common code into factories.
- Extract common behavior into support.

### Scope

- In: the seven files above, the new support files they need and small changes to existing support files.
- Out: production code, the `*EngineDispatch_spec.js` files, `AutoPlanIssueAutoNext_spec.js`, `AutoFixAllCleanupArtifacts_spec.js` (#1085) and `CoauthorTrailers_spec.js`. The last two keep using `commitCommandFixtures.js` unchanged.

### Layout

Each original file becomes a directory named after it (without `_spec.js`), holding one `<concern>_spec.js` per group of `describe` blocks, as done in #1080 to #1083. This applies to all seven files.

Suggested grouping (may be adjusted while implementing, within the line limit):

| Directory | Spec files (by concern) |
| --- | --- |
| the three commit parity directories | commit message (happy path and omitted model coauthor); failures (missing path, detached HEAD, missing argument) |
| `autoPlanIssueCommitPlanParity/` | also `--extra-path` |
| `autoPlanIssueAutoNextParity/` | usage errors and wrong branch; auto key not enabled; auto and clear keys |
| the three commit command directories | argument and path validation, detached HEAD; commit message construction; push output and staging |
| `AutoPlanIssueCommitPlan/` | also `--extra-path` |

### Factories

- A new `spec/support/factories/commitParitySetup.js` for the three commit parity specs: the isolated global config, shell and native repo pair lifecycle, committer identity, `normalizeCommitHash`, reading the last commit log and running both sides.
- A new factory for the auto-next `World` class, `inBoth` and `runBoth`, following the `splitIssueCommandFixture.js` pattern (it registers the Jasmine hooks and returns a state object).
- Setup used by only one original file (plan directory, extra spec files, staged change) goes in a factory when more than one of its new files needs it, and stays in the spec otherwise.

### Shared examples

Unlike the earlier sub-issues, the same behavior is asserted by three spec files here, so shared examples are used:

- `spec/support/sharedExamples/commitParitySharedExamples.js`: the omitted model coauthor table, the detached HEAD refusal and the missing argument case.
- `spec/support/sharedExamples/commitCommandSharedExamples.js` (split in two if it would reach 300 lines): argument validation, detached HEAD, the coauthor trailer and commit template engine cases, and the commit and push output concatenation.

Where titles, subjects or arguments differ between commands, they are parameters, so that spec names do not change. Cases specific to one command (body and `Addresses-Comment` trailers, `$&` agent name, `--extra-path`, staging, path validation) stay in that command's specs.

### Reuse

- `runCommand`, `REPO_ROOT`, `NATIVE_BIN` and `expectParity` from `spec/support/utils/runCommand.js` replace the local copies.
- `commitCommandFixtures.js`, `detachedHead.js`, `gitFixtureRepo.js`, `isolatedGlobalConfig.js` and `tempDir.js` are used as they are.

Alternatives rejected:

- Flat sibling files with a common prefix, which would crowd directories shared with other specs.
- Factories only, without shared examples, which would keep three copies of the same cases.

### Edge cases

- Jasmine rejects duplicate suite names, so each new file's top-level `describe` joins the original top-level title with the nested ones (as in #1083). Full spec names do not change.
- Specs run in random order, so each new file sets up and tears down its own fixtures and shares no mutable state at module level.
- `isolateGlobalConfig` registers hooks, so it is called inside a `describe`, never at module top level.
- Sharing must not weaken assertions: `AutoFixIssueCommitChange` still fails on any `git add` call, since it does not stage.
- New files keep the `_spec.js` suffix, so that `spec/support/jasmine.json` still picks them up.
- Relative imports and repo-root resolution account for the extra directory level.
- #1085 may also touch commit support files; resolve any conflict when the second one merges.

### Testing

- Compare the sorted list of full spec names before and after: it must be identical.
- `yarn test` and `yarn lint` pass in `core/`, and the c8 coverage summary does not drop.

### Compatibility, performance, security and migration

- Test-only change: no behavior, config or data shape changes, so no migration.
- No new root folder, and nothing new prompts the user.
- Parity specs keep their isolated config and local bare remotes, so no spec gains network access.

## Benefits

Smaller specs with shared factories and support are easier to read, review and extend.
