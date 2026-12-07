# Architect Plan: Spec-aware re-dispatch for PR comments in auto-resolve-issue

Main plan: [plan.md](plan.md)

## Shared contracts

Describe exactly what skill-writer implements (see [plan.md](plan.md#shared-contracts)):

- The preflight runs once per actionable batch or CI-failure round in the PR phase.
- Outcomes: `spec-blocked` on fail or scope divergence, `blocked` on script error.
- The spec context comes from `dispatch_agents.md`'s Spec context.
- On comment dispatches, the comment wins over the spec on technical detail, recorded with `Comment over spec:` lines.

## Implementation Steps

### Step 1 — Document PR-phase consumption in spec-pipeline.md

In `docs/agents/architecture/spec-pipeline.md`, replace the trailing line "PR-comment re-dispatches in `auto-resolve-issue/steps/handle_comment.md` do not carry the spec context yet (follow-up #1000)." with a short `## \`auto-resolve-issue\` PR-phase consumption` section (or a sub-list under the existing `auto-fix-issue` consumption section, whichever reads better). It covers:

- **Where.** Actionable PR comments (`handle_comment.md`) and both CI-failure dispatch branches of `process_one_issue.md` run `spec-preflight` once per batch or round, before the first dispatch. Batches with only questions and the Step 1 merge-conflict dispatch don't.
- **Dispatch context.** Same as for `auto-fix-issue` (hub/parts, reading rule).
- **Comment precedence.** For comment dispatches, the owner's comment wins over the spec on technical detail, recorded as `Comment over spec: …` lines. Scope is unchanged (`spec scope divergence:`). CI-failure dispatches keep the base rule.
- **Outcome.** A fail or scope divergence ends the run as `OUTCOME=spec-blocked` with the reason verbatim. The PR stays open, the issue keeps `working`, and recovery is the user's.

## Files to Change

- `docs/agents/architecture/spec-pipeline.md` — add PR-phase consumption, and drop the "follow-up #1000" line.

## Notes

- This is docs only and touches no skill files. Commit it as `architect`.
