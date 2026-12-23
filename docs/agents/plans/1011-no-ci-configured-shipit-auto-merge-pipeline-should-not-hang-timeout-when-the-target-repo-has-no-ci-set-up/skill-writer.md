# Skill-Writer Plan: No CI configured: shipit auto-merge pipeline should not hang/timeout when the target repo has no CI set up

Main plan: [plan.md](plan.md)

## Shared contracts

Relies on the existing, unchanged fact that `CHECKS=""` in the `OUTCOME=ci-stuck` report means "no check-run was ever registered" (as opposed to named check-runs that started and got stuck, which always populate `CHECKS`). Neither `scripter` nor `node` needs to change anything for this message fix to be correct — it is a pure text branch on data the pipeline already reports today.

## Implementation Steps

### Step 1 — Branch the `ci-stuck` message on an empty `CHECKS`

In `auto-resolve-issue/SKILL.md`'s `OUTCOME=ci-stuck PR_NUMBER=<n> REASON=<stuck|timeout> CHECKS="<names>"` section and `auto-fix-all/SKILL.md`'s equivalent section, split the current message:

> CI for PR #`<n>` (issue `<id>`) did not finish: `<reason>` (checks: `<names>`, or "none reported" if `CHECKS` is empty). To unblock it, add an `auto-fix-all.ignored_check_patterns` entry for the check (e.g. via `arcanum config`) or resolve the check on the CI provider. What would you like to do?

into two cases:

- **`CHECKS` is non-empty** (named check-runs are stuck or timed out): keep today's message unchanged, including the `ignored_check_patterns`/"resolve the check on the CI provider" suggestions.
- **`CHECKS` is empty** (`REASON=timeout`, no check-run was ever registered): replace the suggestions with wording that fits — e.g. "CI for PR #`<n>` (issue `<id>`) never reported any checks on its head commit. If this repository genuinely has no CI configured, set `auto-fix-all.ci_configured: false` (e.g. via `arcanum config`) so future `shipit` PRs resolve immediately instead of waiting. What would you like to do?" — and mention the new `auto-fix-all.ci_configured` key so the user discovers the fix for *next* time.

## Files to Change

- `auto-resolve-issue/SKILL.md`
- `auto-fix-all/SKILL.md`

## Notes

- No CI job directly exercises this prose; `skill-reviewer` covers skill-file review manually once the PR is up.
