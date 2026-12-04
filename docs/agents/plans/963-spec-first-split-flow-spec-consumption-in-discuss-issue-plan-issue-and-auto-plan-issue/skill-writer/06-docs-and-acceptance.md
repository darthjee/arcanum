# Docs and manual acceptance check

- `docs/agents/architecture/cross-skill-references.md`: replace the "its future callers are `discuss-issue` and `plan-issue` (#963)" wording with the present tense, and mention that `auto-plan-issue` calls `arcanum/_lib/spec_resolve.sh` directly (never the dialogue).
- Any architecture doc listing the per-issue pipeline outcomes (e.g. `docs/agents/architecture/config-keys.md` / `skill-finish.md`, wherever `OUTCOME=ci-stuck` is enumerated): add `OUTCOME=spec-blocked`.
- Run the manual acceptance check for criterion 3 in `docs/agents/specs/spec-first-split-flow/testing.md` ("the hub is read before planning") against the edited `plan-issue` and note the result in the PR description.

## Files to Change
- `docs/agents/architecture/cross-skill-references.md`
- Pipeline-outcome docs found by `grep -rn "OUTCOME=ci-stuck" docs/agents/architecture`
