# Plan: Spec-aware re-dispatch for PR comments in auto-resolve-issue

Issue: [1000-spec-aware-re-dispatch-for-pr-comments-in-auto-resolve-issue.md](../../issues/1000-spec-aware-re-dispatch-for-pr-comments-in-auto-resolve-issue.md)

## Overview

Make `auto-resolve-issue`'s PR-phase dispatches spec-aware. That covers actionable PR comments (`handle_comment.md`) and failed check-runs (both CI-failure branches of `process_one_issue.md`). Before the first dispatch of each batch, run `arcanum/_lib/spec_preflight.sh`. On `PREFLIGHT=fail`, end with `OUTCOME=spec-blocked`. On `ok` with a non-empty `HUB`, append #995's Spec context block from `auto-fix-issue/steps/dispatch_agents.md`, by reference rather than copied. Comment dispatches add one extra paragraph: the owner's comment wins over the spec on technical detail, recorded as `Comment over spec:` lines. Only skill markdown and one architecture doc change; no scripts change.

## Agents involved

- [skill-writer](skill-writer.md)
- [architect](architect.md)

## Shared contracts

- **Preflight call** (PR phase), once per actionable batch or CI-failure round, before its first dispatch:
  `../../arcanum/_lib/spec_preflight.sh "$REPO_PATH" <id> <PLAN_DIR>`, resolved relative to the `auto-resolve-issue/steps/` folder, with `PLAN_DIR` from `../../auto-fix-issue/scripts/resolve_plan_paths.sh "$REPO_PATH" docs/agents/issues docs/agents/plans <id>`. Output: `PREFLIGHT=ok|fail`, `SUMMARY=<summary>`, then on ok `HUB=<path>` (possibly empty) and zero or more `PART=<path>`.
- **Outcomes**:
  - `PREFLIGHT=fail` → `OUTCOME=spec-blocked REASON="<SUMMARY>"` (verbatim).
  - Script exit `1` → `OUTCOME=blocked AGENT=architect ACTION="spec preflight failed: <error>"`.
  - Scope divergence from any implementer in the batch → `OUTCOME=spec-blocked REASON="spec scope divergence: <d1>; <d2>"`, with the prefix kept once and the descriptions joined with `; `.
- **Comment-precedence line** for commit bodies: `Comment over spec: <what the spec says> -> <what the comment asked, and what was done>`. Applies to PR-comment dispatches only. CI-failure dispatches keep #995's rule (`Spec over plan:`).
- **Section name** in `handle_comment.md` that the other files link to: `## Spec preflight and context` (anchor `#spec-preflight-and-context`).
