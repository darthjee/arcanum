# Keep the spec paths from Step 2b and handle divergence in run.md

`auto-fix-issue/steps/run.md`:

- **Step 2b, `PREFLIGHT=ok`:** keep `HUB` (the `HUB=` value, possibly empty) and the ordered list of `PART=` values as the run's spec context, then continue to Step 3. State that the resume rule already re-runs Step 2b, so the context is always present for Steps 3 to 5. When `HUB` is empty, Steps 3 to 5 behave exactly as today.
- **Step 3, no-output branch** (the architect implements `PLAN_FILE` itself): when `HUB` is non-empty, read the hub, and the parts as described in [dispatch_agents.md](../../../../../auto-fix-issue/steps/dispatch_agents.md)'s spec context, and apply the same precedence rule and `Spec over plan:` commit line. On a scope divergence, fail as in Step 4 below.
- **Step 4:** if a blocked specialist's reason starts with `spec scope divergence:` (or the architect hits one on an unowned plan), **fail with** `dispatch agents`, but pass the reason as the whole `--summary`, **verbatim**. When several specialists report one in the same round, keep the prefix once and join the descriptions with `; `, in `list_plan_agents.sh` order. Collapse any newline in a description to a space. Other blocked reports keep today's `dispatch agents failed: …` form.
- **Step 5:** a scope divergence found by the review, or reported by a re-dispatched agent, fails with `review` and the same verbatim summary.
- **Failed exits:** extend "The one exception…" so it lists both exceptions: the Step 2b `PREFLIGHT=fail` summary, and the `spec scope divergence:` summary from Steps 3 to 5.

## Files to Change
- `auto-fix-issue/steps/run.md`: Steps 2b, 3, 4 and 5, and Failed exits.
