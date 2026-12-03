# run.md, review_and_redispatch.md and handle_comment.md wording
Make the surrounding step files match the commit-and-push reality.

`auto-fix-issue/steps/run.md`:
- **Step 1, `STATUS=conflict`**: add a sentence saying the merge commit made by hand there is not pushed by itself. It reaches the remote with the first `commit_change.sh` call that follows.
- **Step 3, no-output (unsplit) branch**: say "commit and push via `scripts/commit_change.sh`".
- **Step 6**: rewrite "to push the branch and open or mark ready the pull request". The branch is already on the remote because every `commit_change.sh` call pushes; `open_pr.md` only opens the PR or marks it ready.

`auto-fix-issue/steps/review_and_redispatch.md`:
- Where it reminds agents to commit fixes as new commits, add that those commits are already pushed, so history must never be amended or force-pushed. Also add that re-dispatch instructions must not ask for behaviour a pipeline script does not support (e.g. "do not push").

`auto-resolve-issue/steps/handle_comment.md`, "Dispatching" section:
- Say that the `commit_change.sh` call commits and pushes, and that the push is what the PR monitor and CI re-check rely on.
- Add the same rule against changing script behaviour, in the same wording as `dispatch_agents.md`, to the list of things each dispatched agent is given. Add the matching architect-facing line: never instruct an agent to skip the push.
- "If you (architect) are handling a comment/failure yourself": the same cycle, which pushes too.

## Files to Change
- `auto-fix-issue/steps/run.md` — Step 1 conflict note, Step 3 wording, Step 6 wording.
- `auto-fix-issue/steps/review_and_redispatch.md` — already-pushed / no-amend note and the no-unsupported-instructions note.
- `auto-resolve-issue/steps/handle_comment.md` — commit-and-push wording, the rule against changing script behaviour, and the architect-facing line.
