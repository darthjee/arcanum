# Review the Results and Re-dispatch if Needed

When all dispatched agents (or yourself, for an unsplit plan) report back:

1. Read the changed files to verify the implementation matches each agent's plan file.
2. Check that every agent confirmed all tests and lint/checks passed. If an agent reports a failure it did not resolve, treat this as incomplete work.
3. When `PLAN_FILE` has a `## Shared contracts` section (multi-agent plans only), verify that what crosses the boundary between agents — API shape, payload fields, schema, config keys, URLs, or any other interface — was implemented consistently across all of them. Read the relevant files from each agent's changes side by side if needed.
4. Confirm every agent actually committed (via `scripts/commit_change.sh`) rather than leaving uncommitted changes.
5. When `HUB` (the spec context kept by Step 2b in `run.md`) is non-empty, also verify against the spec, not only the plan: read the hub and the parts relevant to the changes, as described in [dispatch_agents.md](dispatch_agents.md)'s "Spec context" section.
   - Technical detail must follow the spec.
   - Every deviation from the plan must carry a `Spec over plan:` line in its commit body (check the commit messages of the changes). A deviation without one is a discrepancy: re-dispatch the responsible agent.
   - If the plan and the spec disagree on what work belongs to the issue (a scope divergence), do not re-dispatch. Fail as in Step 5 of `run.md`, with the verbatim `spec scope divergence: <description>` summary. A scope divergence reported by an agent, or by the review of several agents in one round, is handled the same way, as described in Step 4 of `run.md`.

## If something is wrong or missing

Before re-dispatching, run (resolve the path relative to the `auto-fix-issue` skill folder):

```bash
../arcanum/_lib/capability_check.sh "$REPO_PATH" auto-fix-issue subagent.dispatch
```

On a non-zero exit, do not re-dispatch: relay the `DIAGNOSTIC=` lines (or the error) and **fail with** `review` as in [run.md](run.md#failed-exits).

Re-dispatch only the specific agent(s) responsible, with the same `subagent_type` and index plan file path (`<agent-name>.md`) as before. Use the same commit instructions as in [dispatch_agents.md](dispatch_agents.md).

Before drafting the re-dispatch instruction, run `scripts/list_plan_steps.sh <plan_dir> <agent_name>` (resolved relative to the `auto-fix-issue` skill folder's `scripts/` folder) for the agent being re-dispatched, to check whether its plan is split:

- **No output** — the plan is inline. Describe the fix in prose against the single `<agent-name>.md` file, as before (e.g. "the `/users` endpoint plan calls for a `created_at` field but the frontend plan in `plan.md`'s Shared contracts expects `createdAt` — align the field name with the contract and re-commit via `scripts/commit_change.sh`").
- **One or more lines** — the plan is split. If the discrepancy can be traced to one or more specific steps, call out those step file path(s) by name directly in the re-dispatch instruction (e.g. "the field name in `backend/02-add-validation.md`'s payload doesn't match the contract — fix and re-commit via `scripts/commit_change.sh`"), so the agent only re-reads and re-implements the affected step(s) rather than the whole plan. Fall back to describing the fix in prose against just the index file (`<agent-name>.md`) when the discrepancy spans multiple steps or doesn't map cleanly to any specific one.

Either way, remind the re-dispatched agent to commit any fix as a new commit via `scripts/commit_change.sh` — never amend a previous commit. Earlier commits are already pushed (`commit_change.sh` always pushes), so history must never be amended or force-pushed. Re-dispatch instructions must also never ask for behaviour a pipeline script does not support (e.g. "do not push").

When `HUB` is non-empty, every re-dispatch instruction also carries the same [Spec context](dispatch_agents.md#spec-context) block as the first dispatch, with the same precedence rule. A re-dispatched agent that reports a scope divergence is handled as above, not re-dispatched again.

Repeat the review until the implementation is correct and complete, with no outstanding issues and every agent's work committed.

Do not ask the user anything during this loop — resolve discrepancies yourself based on the plan and the shared contracts.
