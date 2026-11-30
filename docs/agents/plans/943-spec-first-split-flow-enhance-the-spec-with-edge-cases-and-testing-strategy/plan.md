# Plan: Spec-first split flow: enhance the spec with edge cases and testing strategy

Issue: [943-spec-first-split-flow-enhance-the-spec-with-edge-cases-and-testing-strategy.md](../../issues/943-spec-first-split-flow-enhance-the-spec-with-edge-cases-and-testing-strategy.md)

## Overview

A documentation-only spec enhancement of the `spec-first-split-flow` spec hub (`docs/agents/specs/spec-first-split-flow/`). The edge-case and testing decisions already settled in the issue's Solution go into the spec in three places. First, each decision that changes behaviour is written normatively into the part that owns it. Second, a new `testing.md` part holds the edge-case tables, the acceptance mapping, the test locations and fixtures, and the manual acceptance checks. Third, the hub's Key decisions, Scope, Open points, Parts and `## Fold map` are updated. No code, script or skill file changes.

## Context

- Parent epic: #938. This issue is one of the spec enhancement issues (#941 to #944). #941 (reentrancy) and #942 (interaction) are already merged. #944 (alternatives considered) is still open.
- The hub (`specs.md`) lists #943 under Open points and names `testing.md` as the part this issue creates.
- The issue's Solution section is the source of truth for every decision. The implementer transcribes and normalises it into the spec. Do not invent new behaviour. Where a row says "already in `<part>`", check that the part says so and only cross-reference it.
- Spec parts follow the house style of the existing parts: `# Title`, a `Hub: [specs.md](specs.md)` line, short normative bullets, `**Rationale:**` lines where a choice needs justification, and relative links between parts.
- The test helpers named in the acceptance mapping exist under `core/spec/support/`: `dummies/FakeTty.js`, `utils/fakeGhBin.js`, `utils/gitFixtureRepo.js`, `utils/isolatedGlobalConfig.js`. Shim specs follow the `core/spec/bin/<camelName>EngineDispatch_spec.js` naming.

## Steps

- [01 — Write the resolver, pointer, dialogue and interaction rules](plan/01-resolver-pointer-dialogue-interaction-rules.md)
- [02 — Write the guard and ordering rules](plan/02-guard-and-ordering-rules.md)
- [03 — Write the fold rules and close the reentrancy gap](plan/03-fold-and-reentrancy-rules.md)
- [04 — Write the testing.md part](plan/04-write-testing-part.md)
- [05 — Update the hub, and the status if applicable](plan/05-update-hub-and-status.md)

## Notes

- Owner: `architect`. Every file touched is under `docs/agents/`. No specialist agent has work.
- The commits follow the #942 pattern (`docs(specs): ...`). A reasonable split is one commit for the normative rules in the owning parts (steps 01 to 03), one for `testing.md`, and one for the hub.
- Spec status: the hub flips to `Ready`, and the `docs/agents/specs.md` index row's Status column to `Ready`, only if #944 is closed when the PR is prepared. #944 was open when this plan was written. Re-check with `gh issue view 944 --json state` at implementation time and leave `Drafting` if it is still open.
- The hub's "Canonical issue-type label names" open point stays. This issue does not resolve it.
- Two new contract surfaces are named only in the spec here (`CHOICE=repoint` with `PATH=` in `spec_dialogue.sh`, and the native `spec_fold_check` command with its `--verify` mode). They are spec text only. Their implementation belongs to the later implementation issues.
- `testing.md` "Rule in" links must point at real section anchors in the owning parts. Write steps 01 to 03 first, then step 04, so the anchors exist.
