# Point the spec-blocked docs at plan-issue

Where the orchestrators describe the `spec changed since planning:` outcome, say that the recovery is `/plan-issue <id>` (the reason text already carries the hint). The behavior is unchanged: `spec-blocked` still asks nothing and does not retry.

## Files to Change
- `auto-resolve-issue/SKILL.md` — the `OUTCOME=spec-blocked` section: mention `/plan-issue <id>` as the recovery for a changed spec.
- `auto-fix-all/SKILL.md` — same, in its `OUTCOME=spec-blocked` section.
