# Node Plan: Split the oversized shared command specs

Main plan: [plan.md](plan.md)

All paths are relative to `core/`.

## Before changing anything

Record the baseline, keeping the output outside the repo:

- the sorted list of full spec names (a throwaway Jasmine reporter that prints `result.fullName` on `specDone`, passed with `--reporter=`; do not commit it);
- the c8 coverage summary from `yarn test`.

## Rules for every step

- Delete the original file and create a directory named after it, without `_spec.js`, holding `<concern>_spec.js` files.
- Keep every `describe` and `it` title, repeating the outer ones in each new file, so full names do not change.
- Factories with Jasmine hooks follow `spec/support/factories/splitIssueCommandFixture.js`: call them inside `describe`, register the hooks, return a state object. No mutable state at module level.
- Every new or grown file is under 300 lines. The line groups below are a guide: regroup if a file would exceed that.
- Relative imports gain one `../`.

## Steps

- [01 — SpecDialogue](node/01-spec-dialogue.md)
- [02 — PlanRecovery](node/02-plan-recovery.md)
- [03 — nextStepPromptParity](node/03-next-step-prompt-parity.md)
- [04 — SpecPreflight](node/04-spec-preflight.md)
- [05 — NextStepPrompt and verification](node/05-next-step-prompt-and-verification.md)

## CI Checks

- `core/`: `yarn test` (CI job: `test`)
- `core/`: `yarn lint` (CI job: `checks`)

## Notes

- `commandResult` returns only `{stdout, code}`; the `call` helpers must still add `tty` to the result.
- Out of scope: engine dispatch specs and support files already over 300 lines.
