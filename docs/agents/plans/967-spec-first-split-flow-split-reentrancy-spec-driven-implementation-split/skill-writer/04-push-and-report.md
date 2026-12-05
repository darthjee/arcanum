# Push, links, coverage rewrite and report in push.md

Relies on: [reentrancy.md#dependency-links](../../../specs/spec-first-split-flow/reentrancy.md#dependency-links), [reentrancy.md#coverage](../../../specs/spec-first-split-flow/reentrancy.md#coverage), [reentrancy.md#effects-on-the-implementation-split-issue](../../../specs/spec-first-split-flow/reentrancy.md#effects-on-the-implementation-split-issue).

In `arcanum-split-issue/steps/push.md`, after the existing `spec_flow_link.sh` call:

- Document the spec-driven output (`MODE=spec_driven`, `FOLD=`, `FOLD_PROBLEM=`, `FAILED_LINK=`). Each `FAILED_LINK=` line and any `FOLD_PROBLEM=` are listed **prominently** to the user, with the exact `gh api` command. The split still ends as success. `STATUS=failed` (exit 1) keeps the existing **fail with** handling.
- In spec-driven mode, run `../scripts/spec_coverage.sh "$REPO_PATH" <id> resolve <file>:<new_id>...` with the same pairs. On `STATUS=failed`, tell the user that the Coverage table still names sub-issues by title, and why. It is best-effort and never a failure.
- The success report's summary in spec-driven mode adds a reminder: the implementation-split issue's own docs PR sets the hub's `Status` to `Implementing`, along with the Status column in `docs/agents/specs.md`. The split never commits.
- The parent gets the same split label as every split parent (`finish.sh`, unchanged), and stays open.

## Files to Change
- `arcanum-split-issue/steps/push.md` — the spec-driven link output, the coverage resolve, and the report reminder.
