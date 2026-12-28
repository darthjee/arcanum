# Split the commit parity specs

Move the repeated setup into `commitParitySetup.js` (isolated global config, shell and native repo pair lifecycle, committer identity, `normalizeCommitHash`, last commit log, running both sides) and the repeated cases into `commitParitySharedExamples.js` (omitted model coauthor table, detached HEAD refusal, missing argument), with titles and arguments as parameters.

Use `runCommand` (passing the isolated env), `REPO_ROOT`, `NATIVE_BIN` and `expectParity` from `support/utils/runCommand.js` instead of the local copies. Call `isolateGlobalConfig` inside a `describe`. The detached-at-`origin/main` incident case belongs to commit-plan only.

## Files to Change
- `core/spec/bin/autoPlanIssueCommitPlanParity_spec.js` — replaced by a directory: commit message, failures, `--extra-path`
- `core/spec/bin/autoNewIssueCommitIssueParity_spec.js` — replaced by a directory: commit message, failures
- `core/spec/bin/autoFixIssueCommitChangeParity_spec.js` — replaced by a directory: commit message, failures
- `core/spec/support/factories/commitParitySetup.js` — new
- `core/spec/support/sharedExamples/commitParitySharedExamples.js` — new
