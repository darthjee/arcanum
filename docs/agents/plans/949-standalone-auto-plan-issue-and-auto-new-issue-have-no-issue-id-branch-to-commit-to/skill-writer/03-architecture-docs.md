# Update architecture docs

Record the two new callers of `checkout_from_main.sh` and their release behavior.

- `docs/agents/architecture/branch-bootstrap-and-merge-conflicts.md`: the first bullet says `checkout_from_main.sh` "has two callers". Add `auto-plan-issue/steps/run.md` Step 1 (before `resolve_plan_paths.sh`) and `auto-new-issue` (Step 1 when the id is known, after minting otherwise), and state that all four run it unconditionally. In "Closing checkout", add that a top-level `auto-new-issue` releases on every exit after its checkout, and that a top-level `auto-plan-issue` releases through `auto_next.sh` on success and through `checkout_safe_branch.sh` on failed exits.
- `docs/agents/architecture/skill-finish.md`: in the "Branch safety" bullet of the next-step section, note that a standalone top-level `auto-plan-issue` now bootstraps `issue-<id>` itself, so the `auto_next.sh` branch check passes whether it was chained from `discuss-issue` or run on its own.

## Files to Change
- `docs/agents/architecture/branch-bootstrap-and-merge-conflicts.md` — callers list and closing-checkout paragraph.
- `docs/agents/architecture/skill-finish.md` — "Branch safety" bullet.
