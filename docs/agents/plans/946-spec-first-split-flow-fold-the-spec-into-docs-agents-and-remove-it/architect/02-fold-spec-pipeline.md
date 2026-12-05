# Fold the contract into spec-pipeline.md

Replace the stub in `docs/agents/architecture/spec-pipeline.md` with the folded runtime contract. That means removing the "will hold" wording and the "contract currently lives in the spec hub … folded into this file by #946" note.

Use exactly the headings and anchors from the plan's "Destination anchors" table, in this order:

1. Issue-to-spec pointer (`pointer.md`: format, value rules, validation, placement, parser).
2. Resolver (`resolver.md`: safety criterion, states, part paths, symlinks, output shape, properties, then the H3s "Git evidence for missing" and "Restore semantics").
3. Spec dialogue (`dialogue.md`: options, rules, the precedence rule, automation behaviour, interaction mechanics).
4. The resolver dialogue (from `interaction.md`).
5. Push guard (`guard.md`). Drop "Required regression tests", which is build history.
6. Blocked-by ordering (`ordering.md`).
7. Split reentrancy (`reentrancy.md`, with the H3 "Coverage"). `reentrancy.md` has two `## Coverage` sections: merge them into one.
8. The split's flow question (from `interaction.md`: Flow choice persistence and The split's flow question). Drop "Rejected alternatives". Point at `shared/lib/config/keys.json` and `config-keys.md` for the two keys rather than restating them.
9. Fold (the procedure from `fold.md`: the fold issue, step order, then the H3s "Preflight: spec_fold_check", "Post-fold verification" and "Provenance footer", plus "The hub declares the map" and "Fold the final state").

Demote any sub-section whose text would collide with another heading, such as the two "Output contract", "Engine", "Edge cases" and "Automation" sub-sections, to bold run-in labels or prefixed headings. That way, the anchors in the plan's table are the only headings with those names. Rewrite relative links that pointed between spec parts into in-file anchors.

**Implementation wins.** For each section, read the matching code, listed below. Where the code differs, write what the code does, and note each difference for the PR description.

| Section | Code |
| --- | --- |
| Pointer | `core/lib/utils/spec-hub/SpecHubPointer.js` |
| Resolver | `SpecResolver.js`, `SpecGitEvidence.js` and `SpecRestore.js` |
| Dialogues | `core/lib/commands/shared/SpecDialogue.js` and `SpecDialogueMenu.js` |
| Push guard | `SpecPushGuard.js` and `arcanum/_lib/issue_body_push.sh` |
| Ordering | `core/lib/utils/queue/BlockedEntryCheck.js` and `core/lib/utils/issue/BlockerReport.js` |
| Reentrancy | `SpecCoverage.js` and the split skill |
| Flow question | `core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt.js` |
| Fold | `SpecFoldPreflight.js`, `SpecFoldVerify.js`, `SpecFoldFooter.js` and `SpecFoldCheck.js` |

The Fold section must state the status rule as #990 leaves it: `Ready` and `Implementing` pass, `Drafting` fails.

End each H2 section that received content with the provenance footer.

Also update the Spec Pipeline row in `docs/agents/architecture.md`: drop "Currently a stub: the contract lives in the spec-first-split-flow spec until #946 folds it in."

## Files to Change
- `docs/agents/architecture/spec-pipeline.md`: the folded contract, with provenance footers.
- `docs/agents/architecture.md`: the Spec Pipeline row description loses its stub note.
