# Spec preflight and context in handle_comment.md

Add a `## Spec preflight and context` section to `auto-resolve-issue/steps/handle_comment.md`, placed after "Choosing the responsible agent(s)" and before "Dispatching". It's written so the CI-failure branches in `process_one_issue.md` can link to it too. It says:

1. **When.** Once per batch (a `commented` batch, or one CI-failure round), right before the first dispatch, and only when the batch has at least one actionable item. Not once per comment. In a mixed batch, handle every question first ("Replying to a question"), then run the preflight before dispatching the actionable comments. A batch with only questions never runs it.
2. **How.** Resolve `PLAN_DIR` with `../../auto-fix-issue/scripts/resolve_plan_paths.sh "$REPO_PATH" docs/agents/issues docs/agents/plans <id>`, then run `../../arcanum/_lib/spec_preflight.sh "$REPO_PATH" <id> <PLAN_DIR>`, both resolved relative to this file's directory. Branch only on its `PREFLIGHT=` line, and never parse the plan's `Spec:` line or the hub yourself. It runs whether or not the issue declares a spec: no spec means `HUB=` is empty and the dispatch instructions don't change.
3. **Branches.**
   - `PREFLIGHT=fail`: dispatch nothing for the batch. Report `OUTCOME=spec-blocked REASON="<SUMMARY>"` to the caller, with `SUMMARY` exactly as written.
   - Script exits `1`: report `OUTCOME=blocked AGENT=architect ACTION="spec preflight failed: <error>"`.
   - `PREFLIGHT=ok`: keep `HUB` and the ordered `PART` list as the batch's spec context.
4. **Context.** When `HUB` is non-empty, append the [Spec context](../../auto-fix-issue/steps/dispatch_agents.md#spec-context) block from `dispatch_agents.md` to every dispatch instruction, with the literal paths substituted. The same reading rule and precedence apply to the architect when it handles an item itself. For **comment** dispatches only, also append a comment-precedence paragraph, written in this file: the owner's comment wins over the spec on technical detail. Record each difference as its own line in `commit_change.sh`'s `<optional body>` as `Comment over spec: <what the spec says> -> <what the comment asked, and what was done>`. Where the comment is silent, the spec still wins over the plan (`Spec over plan:`). Scope is unchanged: a comment asking for work the spec rules out, or the spec requiring work the issue/plan excludes, stops with `spec scope divergence: <description>`.
5. **Scope divergence.** If any implementer (or the architect) reports `spec scope divergence: …`, stop the batch the same way as a blocked dispatch and report `OUTCOME=spec-blocked REASON="<reason>"` verbatim. When several are reported, keep the prefix once and join the descriptions with `; `. Commits already pushed stay. The PR stays open.

Also update:

- **"Dispatching":** add a bullet saying the instruction includes the spec context from the new section when `HUB` is non-empty.
- **"After dispatching":** a `spec-blocked` outcome goes to the caller instead of resuming monitoring.
- **"Question vs. actionable":** state the questions-first ordering for mixed batches.

## Files to Change

- `auto-resolve-issue/steps/handle_comment.md` — new `## Spec preflight and context` section; small updates to "Question vs. actionable", "Dispatching" and "After dispatching".
