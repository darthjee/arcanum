# Issue: Spec-first split flow: fold the spec into docs/agents and remove it

## Description
**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)

Parent epic: #938 (Spec-first split flow for `arcanum-split-issue`). This epic runs through the flow it introduces (Flow A); the full design decisions live in #938. This is the **fold** issue, named by the hub's `**Folded by:** #946`: it ends the spec's lifecycle.

Every generation, enhancement and implementation issue (#940–#945, #957–#969) is closed. #946 is also blocked by #990: `spec_fold_check` currently refuses the fold (`Status is Ready; only Implementing can be folded`), because the preflight accepts only `Implementing` and the hub was never moved past `Ready`. #990 makes the preflight accept `Ready` or `Implementing`, as the contract says, and moves the hub to `Implementing` on main.

## Problem
The spec under `docs/agents/specs/spec-first-split-flow/` is now implemented. As a pipeline spec, it must not outlive its epic: its durable content has to move into `docs/agents`, and the spec files and index row have to go. About 21 files also reference the spec's part files directly: JS header comments under `core/lib/utils/spec-hub/`, `core/lib/utils/queue/`, `core/lib/utils/issue/` and `core/lib/commands/shared/`; shell headers in `arcanum/_lib/spec_*.sh`, `issue_blockers.sh`, `issue_body_push.sh` and `arcanum-split-issue/scripts/spec_flow_prompt.sh`; links in `docs/agents/architecture/config-keys.md`; and `arcanum-split-issue/templates/fold.tmpl.md`. These references would dangle once the spec is removed.

## Expected Behavior
- No spec files remain under `docs/agents/specs/spec-first-split-flow/`, and its row is gone from `docs/agents/specs.md`.
- Every destination section that received content ends with the provenance footer.
- `docs/agents/architecture/spec-pipeline.md` holds the folded contract instead of the "contract currently lives in the spec hub" stub note.
- No file in the repository, outside `docs/agents/issues/` and `docs/agents/plans/`, references `docs/agents/specs/spec-first-split-flow/`. Each former reference points at the matching section of its new home.
- The folded docs describe what the merged code actually does.
- Closed issues are untouched.
- `spec_fold_check --verify docs/agents/specs/spec-first-split-flow/specs.md 946` passes on the fold PR.
- A re-run with the same map changes nothing and never adds a second footer.

## Solution
1. **Preflight.** Run `arcanum/_lib/spec_fold_check.sh <repo> docs/agents/specs/spec-first-split-flow/specs.md 946` before editing anything, and stop if it fails. It passes only after #990 is merged.
2. **Fold per the hub's `## Fold map`.** Fold only final-state content (API definitions, command and config contracts, usage and usability definitions), rewritten in the present tense of each destination doc under `docs/agents`. Drop build history: status, open points, sequencing, rollout, rejected alternatives, and the fold map itself. The destinations are:
   - `flows.md` → `docs/agents/flow.md`.
   - `pointer.md`, `resolver.md`, `dialogue.md`, `guard.md`, `ordering.md` and `reentrancy.md` → `docs/agents/architecture/spec-pipeline.md`.
   - The `interaction.md` sections Flow choice persistence, The split's flow question and The resolver dialogue → `docs/agents/architecture/spec-pipeline.md`.
   - `fold.md` → `docs/agents/specs.md` (the end of the pipeline-spec lifecycle) and `spec-pipeline.md` (the fold procedure).
   - Everything else → `drop`.
3. **Implementation wins.** Check each folded contract against the merged code under `core/lib/`, `arcanum/_lib/` and `arcanum-split-issue/`. Where the spec and the code disagree, write what the code does, and list every disagreement found in the PR description.
4. **Provenance.** Write `> Folded from spec `docs/agents/specs/spec-first-split-flow/specs.md` by #946.` at the end of each destination section that received content.
5. **Re-point references.** Rewrite every reference to `docs/agents/specs/spec-first-split-flow/<part>.md[#anchor]` to the matching section of `spec-pipeline.md`, `flow.md` or `specs.md`. This covers code comments, shell headers, `config-keys.md` (which links `interaction.md#config-keys`, so it points at `shared/lib/config/keys.json` / the relevant `spec-pipeline.md` section), and `arcanum-split-issue/templates/fold.tmpl.md` (which points at the fold step order in `spec-pipeline.md`). Leave references in `docs/agents/issues/` and `docs/agents/plans/` untouched, because they are history. The provenance footers keep the hub path on purpose, because the resolver greps for it.
6. **Remove, last.** Delete `docs/agents/specs/spec-first-split-flow/` and its row in `docs/agents/specs.md`.
7. **Verify.** Run `spec_fold_check --verify` on the PR's working tree.
- Do not edit closed issues.

## Benefits
- The spec-first lifecycle completes end to end for the first time, proving the fold.
- The runtime contract lives in one permanent doc (`spec-pipeline.md`) that matches the code, instead of in a transient spec.
- No code comment or doc points at removed files.
