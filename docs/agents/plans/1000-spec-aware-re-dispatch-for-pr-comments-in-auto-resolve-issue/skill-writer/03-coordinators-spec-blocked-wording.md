# Coordinators' spec-blocked wording

The coordinators already handle `OUTCOME=spec-blocked` without asking anything and end with a `failed` closing report. Only their explanation needs updating. In `auto-resolve-issue/SKILL.md` ("### `OUTCOME=spec-blocked`", around line 119) and `auto-fix-all/SKILL.md` ("### `OUTCOME=spec-blocked`", around line 162), change "The plan or fix step failed …" so it also covers the PR phase. A spec preflight or scope divergence while handling PR comments or CI failures ends the same way. The PR stays open, and recovery is still the user's (`/plan-issue <id>` for a changed spec). Change nothing else, so the handling and "never asks" rule stay as they are.

## Files to Change

- `auto-resolve-issue/SKILL.md` — `spec-blocked` explanation covers the PR phase.
- `auto-fix-all/SKILL.md` — same.
