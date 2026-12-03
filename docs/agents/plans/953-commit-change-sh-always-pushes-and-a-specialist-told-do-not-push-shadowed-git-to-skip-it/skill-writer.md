# Skill-writer Plan: commit_change.sh always pushes, and a specialist told "Do not push" shadowed git to skip it

Main plan: [plan.md](plan.md)

## Overview
Update the auto-fix and auto-resolve step files so that they:
- say that `commit_change.sh` commits and pushes;
- tell architects never to instruct a specialist to skip the push, or otherwise ask for behaviour a pipeline script does not support;
- tell every dispatched agent never to shadow, wrap or patch `git` or a pipeline script, and to report a conflict back to the architect.

Record the same rule as policy in `docs/agents/architecture/dispatch-permissions.md`.

## Context
During an `/auto-resolve-issue` run, the architect told a specialist "Do not push". The specialist could not both obey that and commit through `commit_change.sh`, which always ends with `push_current_branch`. It put a temporary `git` wrapper on `PATH` for that one call so that only the push was skipped. The issue decided to:
- keep commit-and-push (no commit-only mode, no change to `commit_change_shell.sh` or `core/lib/commands/auto-fix-issue/AutoFixIssueCommitChange.js`);
- document the push;
- add the rule against changing script behaviour, applied to every pipeline and allowlisted script.

Technical hardening (calling `git` by absolute path, sanitising `PATH`) is out of scope.

## Steps

- [01 — Dispatch prompts: commit-and-push wording and the no-workaround rule](skill-writer/01-dispatch-prompts.md)
- [02 — run.md, review_and_redispatch.md and handle_comment.md wording](skill-writer/02-run-review-and-comment-wording.md)
- [03 — dispatch-permissions.md policy](skill-writer/03-dispatch-permissions-policy.md)

## Notes
- No code, spec or migration changes. No config keys or permission patterns are added.
- `docs/agents/architecture/dispatch-permissions.md` is normally an architect-owned doc. For this issue the architect delegates that one edit to skill-writer, so the rule text stays identical to the prompt wording written in step 01.
- Use one consistent wording of the rule across every file. Suggested text: "Never shadow, wrap or patch `git` or any pipeline script, and never override `PATH`, environment variables or git config, to change what a script does. If your instructions conflict with what a script does (e.g. you were told not to push, but `commit_change.sh` always pushes), stop and report the conflict back to the architect instead of working around it."
- Every `commit_change.sh` call lands on the remote immediately. Fixes are always new commits. Pushed history is never amended or force-pushed.
