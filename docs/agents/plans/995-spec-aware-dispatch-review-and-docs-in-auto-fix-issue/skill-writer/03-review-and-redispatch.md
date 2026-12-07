# Spec-aware review and re-dispatch

`auto-fix-issue/steps/review_and_redispatch.md`:

- Add a review check that applies when `HUB` is non-empty:
  - read the hub and the relevant parts, and verify the changes against them as well as against the plan;
  - technical detail must follow the spec;
  - every deviation from the plan must carry a `Spec over plan:` line in its commit body, so a deviation without one is a discrepancy to re-dispatch.
- If the review finds a scope divergence (the plan and spec disagree on what work belongs to the issue), it does not re-dispatch. It fails per `run.md` Step 5 with the `spec scope divergence: <description>` summary.
- Re-dispatch instructions carry the same spec context block as the first dispatch ([dispatch_agents.md](../../../../../auto-fix-issue/steps/dispatch_agents.md)'s "Spec context"), and the same precedence rule.

## Files to Change
- `auto-fix-issue/steps/review_and_redispatch.md`: the spec review check, the divergence exit and the re-dispatch spec context.
