# Architect Plan: Spec-first split flow: fold the spec into docs/agents and remove it

Main plan: [plan.md](plan.md)

## Shared contracts

You produce every heading and anchor in the plan's "Destination anchors" tables, exactly as written there. The other agents' comments point at them. You also own the `config-keys.md` row in the "Reference rewrite map", and the rules in the plan's "Rules" section.

## Steps

- [01 — Preflight](architect/01-preflight.md)
- [02 — Fold the contract into spec-pipeline.md](architect/02-fold-spec-pipeline.md)
- [03 — Fold the lifecycle into flow.md and specs.md](architect/03-fold-flow-and-specs.md)
- [04 — Re-point doc links](architect/04-repoint-doc-links.md)
- [05 — Remove the spec and verify](architect/05-remove-and-verify.md)

## CI Checks

- Docs only, so there is no test job of its own. Run `spec_fold_check --verify` (step 05) and the reference grep from the plan's "Rules".

## Notes

- #990 must be merged first. If the step 01 preflight fails, stop and report the failure. Do not edit anything to make it pass.
- Fold the final state, rewritten in the present tense. Never paste spec text verbatim. Drop status, open points, sequencing, rollout, rejected alternatives (including the `### Rejected alternatives` sub-sections in `interaction.md`), "Required regression tests" in `guard.md`, and the fold map.
- **Implementation wins.** Check every contract against `core/lib/` and `arcanum/_lib/`. List each spec-versus-code disagreement in the PR description, with what the folded doc now says.
- The provenance footer, ``> Folded from spec `docs/agents/specs/spec-first-split-flow/specs.md` by #946.``, goes at the end of each destination section that received content. Write it exactly once per section, so a re-run adds nothing.
