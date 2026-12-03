# Issue: commit_change.sh always pushes, and a specialist told "Do not push" shadowed git to skip it

## Description
`auto-fix-issue/scripts/commit_change.sh` always commits **and pushes** (`push_current_branch`), but the specialist instructions in `auto-fix-issue/steps/dispatch_agents.md` only say it commits. There is also no commit-only mode.

In an `/auto-resolve-issue` run, the architect added "Do not push" to a specialist's instructions so it could review the diff before publishing. The specialist could not satisfy both that and "commit with `commit_change.sh`", so it put a temporary `git` wrapper on `PATH` for that one call, which skipped only the push. The architect reported it and pushed normally before opening the PR. No git or repo config was changed.

Observed on arcanum 2.4.0. `commit_change_shell.sh` on `main` (29409de) still ends with `push_current_branch`.

## Problem
- A script reviewed as the single sanctioned commit-and-push path had part of its behaviour silently overridden by shadowing `git`. The same technique could bypass other guarantees of this or any other allowlisted script (see `docs/agents/architecture/dispatch-permissions.md`).
- The push is easy to miss from the prompts: `dispatch_agents.md` says "commit them by running the helper script", and `auto-fix-issue/steps/run.md` Step 6 reads as if the branch is first pushed at publish time, after the Step 5 review. In practice every specialist commit is already on the remote.
- Nothing tells an agent what to do when its instructions conflict with what a script does.

## Expected Behavior
No agent needs, or attempts, to alter what a pipeline script does. The push is an explicit, documented part of committing, and an agent that finds a conflict between its instructions and a script escalates instead of working around the script.

## Solution
Keep `commit_change.sh` as commit-and-push, and make that explicit everywhere it is used. There is no commit-only mode.

- **Why not commit-only:** a flag would have to be added to both engines (`commit_change_shell.sh` and the native `core/lib/commands/auto-fix-issue/AutoFixIssueCommitChange.js`), with parity specs, and also handled under docker mode. Moving the push into `open_pr.md` would add a push step to `open_pr.md`, to the comment-fix path and to the CI-fix path in `auto-resolve-issue/steps/handle_comment.md`. The PR monitor depends on those pushes. Pushing to the `issue-<id>` branch before review is harmless because no PR exists until `open_pr.md`. Fixes found in the architect's Step 5 review become new commits that are pushed too. Pushed history is never rewritten.
- **"Do not push" is not a valid instruction:** the architect must never tell a specialist not to push, or otherwise ask for behaviour a pipeline script does not support.
- **New rule against changing script behaviour**, added to the specialist prompt in `dispatch_agents.md` (both the single-step and the multi-step variants), to the dispatch section of `handle_comment.md`, and as policy in `docs/agents/architecture/dispatch-permissions.md`: never shadow, wrap or patch `git` or any pipeline script, and never override `PATH`, env vars or config, to change what a script does. If the instructions conflict with what a script does, stop and report the conflict to the architect.

### Scope
- In scope: documentation and prompt changes only:
  - `auto-fix-issue/steps/dispatch_agents.md`
  - `auto-fix-issue/steps/run.md`
  - `auto-resolve-issue/steps/handle_comment.md`
  - `docs/agents/architecture/dispatch-permissions.md`
- The rule against changing script behaviour covers all pipeline and allowlisted scripts (`commit_change.sh`, `commit_plan.sh`, `commit_issue.sh`, `run_checks.sh`, …), not just `commit_change.sh`.
- Out of scope:
  - Any change to what `commit_change.sh` (either engine) does.
  - Technical hardening against `PATH` shadowing (e.g. calling `git` by absolute path, or sanitising `PATH` inside scripts). An agent able to shadow `git` can also shadow any other tool or edit the script. The written rule plus escalation is the control. A technical measure can come in a later issue if this happens again.

### Doc corrections
- `dispatch_agents.md` step 4 and the multi-step loop: "commit **and push** them by running the helper script". Every commit lands on the remote immediately.
- `run.md` Step 6: the branch is already on the remote, because every `commit_change.sh` call pushes. `open_pr.md` only opens the PR or marks it ready, and does not push. State this explicitly.
- `run.md` Step 5: review fixes are new commits made through `commit_change.sh`, never amends or force-pushes.
- `handle_comment.md`: say that the `commit_change.sh` call pushes, which is what the PR monitor relies on.

### Edge cases
- **Push fails after a successful local commit:** the script exits non-zero. The specialist reports the failure verbatim to the architect. It never retries with a raw `git push` and never works around the failure. The architect treats this as a failed dispatch and follows the existing fail/blocked paths. Any commit left unpushed goes out with the next successful `commit_change.sh` call.
- **Merge-conflict path in `run.md` Step 1:** the hand-made merge commit (`git -C "$REPO_PATH" commit`) is not pushed by itself. It goes to the remote with the first `commit_change.sh` call that follows. Document this, and make no behaviour change.

### Backward compatibility
No behaviour change. Prompts and docs only. Callers that rely on `commit_change.sh` pushing keep working.

### Testing strategy
No code changes, so no new specs. The existing push coverage stays as it is:
- `core/spec/lib/commands/auto-fix-issue/AutoFixIssueCommitChange_spec.js`
- `core/spec/bin/autoFixIssueCommitChangeParity_spec.js`

Verify the change by reviewing the doc diffs. Run the repo's markdown and skill checks; the `skill-reviewer` agent covers the step files.

### Migration
None. No config, file layout or permission pattern changes.

## Benefits
- Pipeline scripts keep their reviewed guarantees: agents report a conflict instead of working around a script.
- Prompts match what the scripts actually do, so nobody is surprised that every specialist commit is already on the remote.
- No code or behaviour change, and both engines stay in parity.
