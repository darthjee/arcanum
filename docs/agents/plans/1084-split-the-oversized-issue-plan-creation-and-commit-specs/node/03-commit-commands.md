# Split the commit command specs

Move the cases asserted by all three specs into `commitCommandSharedExamples.js` (split in two if it would reach 300 lines): argument validation, detached HEAD, coauthor trailer and commit template engine cases, commit and push output concatenation. Command class, run arguments, subject, usage message, agent name and differing titles are parameters.

Keep in each command's own specs: path validation, staging, `--extra-path`, body and `Addresses-Comment` trailers, the `$&` agent name. `AutoFixIssueCommitChange` must still fail on any `git add` call.

## Files to Change
- `core/spec/lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan_spec.js` — replaced by a directory: validation and detached HEAD, commit message, push output and staging, `--extra-path`
- `core/spec/lib/commands/auto-new-issue/AutoNewIssueCommitIssue_spec.js` — replaced by a directory: validation and detached HEAD, commit message, push output and staging
- `core/spec/lib/commands/auto-fix-issue/AutoFixIssueCommitChange_spec.js` — replaced by a directory: validation and detached HEAD, commit message, push output
- `core/spec/support/sharedExamples/commitCommandSharedExamples.js` — new
