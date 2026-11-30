# Write the testing.md part

Create `docs/agents/specs/spec-first-split-flow/testing.md`, the new spec part. It follows the house style (`# Edge Cases and Testing Strategy`, then `Hub: [specs.md](specs.md)`) and has the four sections the issue's "Spec deliverable" defines:

1. **`## Edge cases`**, with one `###` subsection and one table per area: Resolver (12 rows), Push guard (11 rows), Queue entry and pop (12 rows), Fold (12 rows), Interaction (8 rows). The columns are **Case | Expected behaviour | Rule in | Test**.
   - "Case" and "Expected behaviour" are condensed from the issue's tables.
   - "Rule in" links the owning part's section, for example `[resolver.md](resolver.md#part-paths)`, using the anchors written in steps 01 to 03. The part stays the source of truth, so keep "Expected behaviour" short and non-contradictory.
   - "Test" names the planned spec (for example the resolver spec, the guard spec, the `autoFixAllQueue*` / `push-issue-to-queue` specs, the `spec_fold_check` spec, the `spec_dialogue` / `spec_flow_prompt` specs), or "accepted, untested" for out-of-scope rows (guard row 10, the fetch and push race).
   - Open the queue subsection with the note on `queue.sh pop` keeping the in-progress issue at the head. Open the fold subsection with the note that "partial failure" means an interrupted run on the issue branch, and that merging is atomic.
2. **`## Acceptance mapping`**: the 11-row table from the issue's "Testing strategy: acceptance mapping" (# | Acceptance criterion | Planned tests), linking criteria back to [acceptance.md](acceptance.md). State that every criterion is mapped to at least one test, and note the extra coverage of the queue rows.
3. **`## Test locations`**: for each new command (resolver, push guard, `spec_dialogue`, `spec_flow_prompt`, `spec_fold_check`), its `core/spec/lib/...` spec and its `core/spec/bin/<camelName>EngineDispatch_spec.js` shim spec. Then the reused helpers in `core/spec/support` (`dummies/FakeTty.js`, `utils/fakeGhBin.js`, `utils/gitFixtureRepo.js`, `utils/isolatedGlobalConfig.js`). Then the new fixtures:
   - Git histories built with `gitFixtureRepo`: never added, added then deleted, renamed, and a shallow clone.
   - `fakeGhBin` issue bodies (pointer kept, dropped, changed, fenced, duplicate, invalid, absent) and dependency responses (open, `completed`, not planned, duplicate, cross-repo, fetch failure).
   - The Flow C golden fixture of recorded `gh` calls, captured **before** the change.
   Exact lib paths are not fixed yet. Name them by command and let the implementation issues place them.
4. **`## Manual acceptance checks`**: the prose-only checks, each with numbered steps and an expected result.
   - Criterion 3: `plan-issue` reads the hub and parts before planning.
   - Criterion 7: folded content is rewritten in the destination's present-tense voice.

## Files to Change

- `docs/agents/specs/spec-first-split-flow/testing.md`: new spec part (edge cases, acceptance mapping, test locations and fixtures, manual acceptance checks).
