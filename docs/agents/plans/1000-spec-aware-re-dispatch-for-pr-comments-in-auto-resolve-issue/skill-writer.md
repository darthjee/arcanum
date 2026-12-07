# Skill-writer Plan: Spec-aware re-dispatch for PR comments in auto-resolve-issue

Main plan: [plan.md](plan.md)

## Shared contracts

The architect's `spec-pipeline.md` update describes the behaviour below, so match it exactly:

- New section `## Spec preflight and context` in `auto-resolve-issue/steps/handle_comment.md` (anchor `#spec-preflight-and-context`). `process_one_issue.md`'s CI-failure branches link to it.
- Preflight: `../../arcanum/_lib/spec_preflight.sh "$REPO_PATH" <id> <PLAN_DIR>`, with `PLAN_DIR` from `../../auto-fix-issue/scripts/resolve_plan_paths.sh "$REPO_PATH" docs/agents/issues docs/agents/plans <id>`. Both are resolved relative to the `auto-resolve-issue/steps/` folder.
- Outcomes:
  - `PREFLIGHT=fail` → `OUTCOME=spec-blocked REASON="<SUMMARY>"` (verbatim).
  - Script exit `1` → `OUTCOME=blocked AGENT=architect ACTION="spec preflight failed: <error>"`.
  - Scope divergence → `OUTCOME=spec-blocked REASON="spec scope divergence: …"`, with the prefix once and descriptions joined with `; `.
- Comment dispatches add the `Comment over spec: <what the spec says> -> <what the comment asked, and what was done>` commit-body line. CI-failure dispatches don't.

## Steps

- [01 — Spec preflight and context in handle_comment.md](skill-writer/01-handle-comment-spec-preflight.md)
- [02 — Wire CI-failure branches and spec-blocked in process_one_issue.md](skill-writer/02-process-one-issue-wiring.md)
- [03 — Coordinators' spec-blocked wording](skill-writer/03-coordinators-spec-blocked-wording.md)

## CI Checks

- None run on skill markdown. Check consistency by hand: the anchor links resolve, and every `OUTCOME=spec-blocked` mention agrees across `handle_comment.md`, `process_one_issue.md`, `auto-resolve-issue/SKILL.md` and `auto-fix-all/SKILL.md`. The `skill-reviewer` agent checks for no inline deterministic logic.

## Notes

- Don't copy the Spec context block text from `auto-fix-issue/steps/dispatch_agents.md`. Link to its `### Spec context` section, and tell the architect to append it with the literal `HUB`/`PART` paths substituted, as that section already says.
- `dispatch_agents.md`'s block talks about "the plan". For a comment dispatch, the comment-precedence paragraph explains how the comment relates to the spec. Keep "Spec over plan:" for cases where the comment is silent.
- Out of scope, so don't touch: the merge-conflict dispatch in `process_one_issue.md` Step 1, "Replying to a question", and anything under `auto-fix-issue/`.
