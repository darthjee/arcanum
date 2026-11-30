# Plan: Spec-first split flow: enhance the spec with flow choice and interaction

Issue: [942-spec-first-split-flow-enhance-the-spec-with-flow-choice-and-interaction.md](../../issues/942-spec-first-split-flow-enhance-the-spec-with-flow-choice-and-interaction.md)

## Overview

A docs-only enhancement of the pipeline spec at `docs/agents/specs/spec-first-split-flow/`. A new part, `interaction.md`, records the derived flow choice, the two config keys, the split's flow question and the resolver dialogue. The hub and the existing parts are then reworded to link it.

## Context

The GitHub body of #942 holds the settled decisions (its `Solution` section) and is the source for this plan. The local issue file is the shorter pre-enhancement text.

## Steps

- [01 - Write the interaction part](plan/01-write-interaction-part.md)
- [02 - Update the hub](plan/02-update-hub.md)
- [03 - Reword the existing parts](plan/03-reword-existing-parts.md)

## Notes

- Everything is in the architect's scope (`docs/agents/`), so there is no agent split.
- Out of scope: implementing any decision (keys, scripts, skill steps), amending `next/003.instructions.md` or the `/init-claude` seed, editing #938, and #943/#944 content.
- #943 and #944 are still open, so the hub `Status` stays `Drafting` and the `docs/agents/specs.md` status is unchanged. Re-check before the PR.
