# Wire CI-failure branches and spec-blocked in process_one_issue.md

Edit `auto-resolve-issue/steps/process_one_issue.md`:

1. **CI-failure branches.** There are two: "If CI `failed`" after `wait_ci.sh` (around line 199), and the `failed` output of `wait_ci_and_merge.sh` (around line 254). In both, before dispatching, run [handle_comment.md](handle_comment.md#spec-preflight-and-context)'s "Spec preflight and context" once for the round. Append the Spec context to the dispatch instructions when `HUB` is non-empty, without the comment-precedence paragraph, since #995's rule applies unchanged. On `spec-blocked` (preflight fail or scope divergence), stop and report `OUTCOME=spec-blocked REASON="<reason>"` at the top level, next to the existing `OUTCOME=blocked` sentence.
2. **`commented` branch (around line 266).** Pass up `OUTCOME=spec-blocked REASON="<reason>"` from `handle_comment.md` in the same way as `OUTCOME=blocked`: stop processing and report it at the top level, without going back to "Monitor the PR".
3. **Outcome description.** Where the file explains the `spec-blocked` outcome (the intro outcome list and the plan/fix-step bullets around lines 74 and 92), add that it can also come from the PR phase. The issue keeps its `working` tag, and the PR stays open with any commits already pushed.
4. **Leave alone** the Step 1 merge-conflict dispatch (`STATUS=conflict`). It stays out of scope.

## Files to Change

- `auto-resolve-issue/steps/process_one_issue.md` — spec preflight in both CI-failure branches; pass `spec-blocked` up from the `commented` branch and the CI branches; outcome wording.
