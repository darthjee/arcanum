# node Plan: auto-fix-issue's spec preflight has no recovery path for Spec Generation issues (self-referential pointer)

Main plan: [plan.md](plan.md)

## Steps

- [01 — Add the Spec Generation exemption to SpecPreflight](node/01-add-generation-exemption.md)
- [02 — Add unit tests for the exemption](node/02-add-preflight-tests.md)
- [03 — Update the spec-pipeline architecture doc](node/03-update-spec-pipeline-doc.md)

## CI Checks

- `core/`: `cd core && yarn test` (CI job: `test`)
- `core/`: `cd core && yarn lint` (CI job: `checks`)

## Notes

- No spec hub governs this issue (`STATE=none`); nothing to stamp.
- `docs/agents/architecture/spec-pipeline.md`'s "Fix-step preflight" section and verdict table are tightly coupled to the exact code change in step 01 (a new verdict row), so updating them is kept in this same plan rather than split into a separate agent file — there is no cross-agent interface here, only one cohesive change to one command and the doc that describes it.
- The PR-phase preflight (`auto-resolve-issue/steps/handle_comment.md`) and every interactive dialogue (`discuss-issue`, `plan-issue`) need no code change: they already call the same shared `SpecPreflight.inspect`/resolver, so they inherit the fix for free. No step touches them.
