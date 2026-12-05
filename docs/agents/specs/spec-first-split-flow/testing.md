# Edge Cases and Testing Strategy

Hub: [specs.md](specs.md)

This part lists the edge cases of every piece, maps each acceptance criterion to its planned tests, places the tests and fixtures, and describes the checks that stay manual. For behaviour, the part linked under **Rule in** is the source of truth.

## Edge cases

### Resolver

| Case | Expected behaviour | Rule in | Test |
| --- | --- | --- | --- |
| A part link escapes the spec root (`..`, an absolute path, another topic) | `not_ready` / `invalid`; nothing is read | [resolver.md](resolver.md#part-paths) | Resolver spec |
| Pointer link text differs from its target | `invalid` | [pointer.md](pointer.md#value-rules) | Resolver spec |
| A second pointer line, even with a different path | The first match wins; a `warnings[]` entry is added | [pointer.md](pointer.md#placement) | Resolver spec |
| A pointer inside a fenced code block (```` ``` ```` or `~~~`) | Ignored by the shared parser | [pointer.md](pointer.md#parser) | Resolver spec and guard spec |
| A symlink: the hub, a part or the topic directory | `invalid` | [resolver.md](resolver.md#symlinks) | Resolver spec |
| A renamed topic (`git mv` of the hub or directory) | `missing` with `renamed_to`; the dialogue offers to update the pointer | [resolver.md](resolver.md#git-evidence-for-missing), [dialogue.md](dialogue.md#options) | Resolver spec and `spec_dialogue` spec |
| Links in the hub outside `## Parts` | Ignored; a single-file hub has an empty `parts[]` | [resolver.md](resolver.md#part-paths) | Resolver spec |
| A part that is a directory or not `.md`; a part listed twice | Directory or non-`.md`: `invalid`. Listed twice: deduplicated silently | [resolver.md](resolver.md#part-paths) | Resolver spec |
| A pointer path that is not a hub shape or not canonical (`./`, `//`, a trailing `/`) | `invalid`, with no normalisation | [pointer.md](pointer.md#parser) | Resolver spec |
| Trailing text after the link on the pointer line | `invalid` | [pointer.md](pointer.md#parser) | Resolver spec |
| A shallow clone, or git unavailable | `missing` with `history: unknown`; Restore is not offered | [resolver.md](resolver.md#git-evidence-for-missing) | Resolver spec |
| The spec exists only in the working tree (uncommitted) | `ready` | [resolver.md](resolver.md#git-evidence-for-missing) | Resolver spec |

### Push guard

| Case | Expected behaviour | Rule in | Test |
| --- | --- | --- | --- |
| The current body has no pointer; the new body adds one | Pass, with a warning | [guard.md](guard.md#outcomes) | Guard spec |
| Dropped pointer, with a new body that opens with an H1, has no H1 or is empty | Re-inserted at the canonical spot; an empty body becomes the pointer line alone | [guard.md](guard.md#outcomes) | Guard spec |
| The pointer is kept verbatim but moved to another line | Pass, without relocating it; the resolver warns | [guard.md](guard.md#outcomes) | Guard spec |
| Cosmetic reformatting (trailing whitespace, CRLF) | Normalised before the compare, so it passes; any other difference is a change | [guard.md](guard.md#mechanism) | Guard spec |
| The new body moves the pointer into a fenced code block | Treated as dropped; re-inserted, and the fenced copy stays | [guard.md](guard.md#outcomes) | Guard spec |
| The current pointer is itself `invalid` | Protected verbatim | [guard.md](guard.md#outcomes) | Guard spec |
| The current body has two pointer lines | Only the first match is protected | [guard.md](guard.md#outcomes) | Guard spec |
| Fetching the current body fails | Fail closed: the push is refused with a non-zero exit | [guard.md](guard.md#mechanism) | Guard spec |
| `--allow-pointer-change` with a new body that drops the pointer | The pointer is re-inserted; the override never permits a removal | [guard.md](guard.md#pointer-changes) | Guard spec |
| The body is edited on GitHub between the guard's fetch and the push | Accepted race, out of scope | [guard.md](guard.md#outcomes) | Accepted, untested |
| A closed issue | Same behaviour as an open one | [guard.md](guard.md#outcomes) | Guard spec |

### Queue entry and pop

`queue.sh pop` removes the head only once the issue is done, so the issue `auto-fix-all` is working on stays at the head of the queue file. Refusals are per id, like Epics.

| Case | Expected behaviour | Rule in | Test |
| --- | --- | --- | --- |
| Fetching dependencies fails at queue entry | The id is accepted with a warning | [ordering.md](ordering.md#fetch-failure) | `push-issue-to-queue` specs |
| Fetching dependencies fails at pop | Fail closed: the item fails and leaves the queue | [ordering.md](ordering.md#fetch-failure) | `autoFixAllQueue*` specs |
| A blocker closed as not planned or as a duplicate | Still blocking: refused at entry, failed at pop | [ordering.md](ordering.md#queue-entry), [pop time](ordering.md#pop-time) | `push-issue-to-queue` and `autoFixAllQueue*` specs |
| A blocker reopened after the dependent was queued | Caught at pop: `blocked by #<b>`; the item leaves the queue | [ordering.md](ordering.md#pop-time) | `autoFixAllQueue*` specs |
| A blocker fails at pop while its dependents are still queued | No cascade removal; each dependent fails at its own pop | [ordering.md](ordering.md#pop-time) | `autoFixAllQueue*` specs |
| A cross-repo blocker (`owner/repo#n`) | Refused at entry while open; pop treats it like any open blocker | [ordering.md](ordering.md#cross-repo-blockers-and-cycles) | `push-issue-to-queue` and `autoFixAllQueue*` specs |
| A dependency cycle | Refused naturally at entry; the message names the blocker | [ordering.md](ordering.md#cross-repo-blockers-and-cycles) | `push-issue-to-queue` specs |
| A dependent listed before its blocker in one push | The dependent is refused and the blocker is pushed; no reordering | [ordering.md](ordering.md#queue-order) | `push-issue-to-queue` specs |
| The id is already queued | Same as today | No new rule | `push-issue-to-queue` specs |
| A blocker added after queue entry | Caught at pop | [ordering.md](ordering.md#pop-time) | `autoFixAllQueue*` specs |
| `auto-resolve-issue` started directly with an open blocker | Fails on start with `blocked by #<b>` | [ordering.md](ordering.md#pop-time) | `autoFixAllQueue*` specs |
| A blocker queued behind the dependent | The dependent is refused at entry; if it was queued first, it fails at its pop | [ordering.md](ordering.md#queue-order) | `push-issue-to-queue` and `autoFixAllQueue*` specs |

### Fold

The fold is a fold-type issue carried out by an implementation agent in a single PR. "Partial failure" means an interrupted run on the issue branch; merging the PR is atomic.

| Case | Expected behaviour | Rule in | Test |
| --- | --- | --- | --- |
| A re-run after an interrupted fold | Ordered steps; the spec is read from the base branch when needed; nothing is duplicated | [fold.md](fold.md#step-order) | None planned (fold agent behaviour) |
| An open issue still carries the same pointer | `spec_fold_check` refuses and lists those issues | [fold.md](fold.md#preflight-spec_fold_check), [reentrancy.md](reentrancy.md#dependency-links) | `spec_fold_check` spec |
| An incomplete fold map | Refused, listing the unmapped entries | [fold.md](fold.md#preflight-spec_fold_check) | `spec_fold_check` spec |
| Files in the topic directory not listed under `## Parts` | Refused, listing them | [fold.md](fold.md#preflight-spec_fold_check) | `spec_fold_check` spec |
| A map destination that does not exist yet | Created | [fold.md](fold.md#step-order) | None planned (fold agent behaviour) |
| A map destination outside `docs/agents/`, or containing `..` | Refused | [fold.md](fold.md#preflight-spec_fold_check) | `spec_fold_check` spec |
| A map destination inside `docs/agents/specs/` | Refused | [fold.md](fold.md#preflight-spec_fold_check) | `spec_fold_check` spec |
| A listed part that is absent at the base ref | Refused | [fold.md](fold.md#preflight-spec_fold_check) | `spec_fold_check` spec |
| The preflight run after the spec files were deleted on the branch | Passes, because the base ref is read | [fold.md](fold.md#preflight-spec_fold_check) | `spec_fold_check` spec |
| A reused topic path with a footer from an older fold | Idempotency is keyed on (hub path, fold issue), so a new footer is added; every match is reported | [fold.md](fold.md#provenance-footer) | `spec_fold_check` spec (`--verify`) and resolver spec |
| The hub's `Status` is `Drafting` | Refused | [fold.md](fold.md#preflight-spec_fold_check) | `spec_fold_check` spec |
| The hub's `Status` is `Ready` or `Implementing` | Allowed | [fold.md](fold.md#preflight-spec_fold_check) | `spec_fold_check` spec |
| `**Folded by:**` is missing or names a different issue | Refused | [fold.md](fold.md#preflight-spec_fold_check) | `spec_fold_check` spec |
| The `specs.md` index row is already gone | No-op | [fold.md](fold.md#step-order) | None planned (fold agent behaviour); the end state is checked by `--verify` |
| A single-file hub | Only the file is removed | [fold.md](fold.md#step-order) | None planned (fold agent behaviour); the end state is checked by `--verify` |
| A pointer-carrying issue opened after the fold merged | `missing`, with the deletion commit and "content folded into `{destination}`" | [resolver.md](resolver.md#git-evidence-for-missing) | Resolver spec |

### Interaction

| Case | Expected behaviour | Rule in | Test |
| --- | --- | --- | --- |
| The TTY closes mid-prompt, or Ctrl-C (SIGINT) | A dismissal: `CHOICE=abort` for the dialogue, declined for the flow question; SIGINT exits `130` | [flow question](interaction.md#edge-cases), [resolver dialogue](interaction.md#edge-cases-1) | `spec_dialogue` and `spec_flow_prompt` specs |
| Restore when some target paths already exist | Only absent paths are written; nothing is overwritten | [interaction.md](interaction.md#actions-the-script-performs) | `spec_dialogue` spec |
| Restore in `partial` with parts deleted in different commits | "Restore from `{latest deletion commit}`"; a part still missing prompts again | [interaction.md](interaction.md#edge-cases-1) | `spec_dialogue` spec |
| A free-text "Other" answer in the dialogue's `AskUserQuestion` fallback | Treated as Chat, except in the Fix flow, where it is the `--fix-path` value | [interaction.md](interaction.md#edge-cases-1) | None planned (skill prose) |
| Terminal escape sequences in issue-derived strings | Control characters are stripped | [interaction.md](interaction.md#security-and-performance) | `spec_dialogue` spec |
| A `--fix-path` rejected repeatedly | No attempt cap; Abort is always available | [interaction.md](interaction.md#edge-cases-1) | `spec_dialogue` spec |
| The split's draft records Flow A or B, but the issue has gained a pointer | `reentrancy.md` wins; the split says why and updates the draft | [interaction.md](interaction.md#edge-cases) | None planned (skill prose) |
| Repoint to a path that is itself `not_ready` | The resolver re-runs and the new state prompts again | [interaction.md](interaction.md#edge-cases-1) | `spec_dialogue` spec |

## Acceptance mapping

Every criterion in [acceptance.md](acceptance.md) is mapped to at least one planned test. The numbers follow the order of the criteria there.

| # | Acceptance criterion | Planned tests |
| --- | --- | --- |
| 1 | Flow C output unchanged | Golden test on the split's push scripts. A Flow C draft runs with `fakeGhBin`; the recorded `gh` calls and bodies are compared with a fixture captured **before** the change. It also asserts no pointer line and no `dependencies/blocked_by` calls. |
| 2 | Flow A: four ordered types with the same pointer | Push-script test with a Flow A draft and `fakeGhBin`. It asserts the type labels, the identical pointer at the canonical spot in every body, and exactly the edges from [ordering.md](ordering.md#edges-per-flow) (REST calls recorded). |
| 3 | A valid pointer leads `plan-issue` to read the hub first | `spec_dialogue --context plan` spec: on `ready` it prints `STATE=ready`, `HUB=` and the `PART=` lines in `## Parts` order. "Before planning" is skill prose, so it is a [manual acceptance check](#criterion-3-the-hub-is-read-before-planning). |
| 4 | Absent file, no deletion history: "generation has not run", automation blocked | Resolver spec with `gitFixtureRepo` (path never added): `missing`, history `none`. A spec on the non-interactive resolver CLI that `auto-plan-issue` uses: exit `0` with `STATE=not_ready`, the reason and the path (the state is data; `auto-plan-issue` turns it into its failure). A shallow-clone fixture checks `history: unknown`. |
| 5 | A deleted file yields the deletion commit and the restore option | Resolver spec with add-then-delete commits: the commit is reported. `spec_dialogue` spec with `FakeTty`: Restore is offered; choosing it writes only absent paths and re-resolves. |
| 6 | A pointer drop is re-inserted, a change is refused, never silently | Guard spec with `fakeGhBin` serving the current body: the three regression tests from [guard.md](guard.md#required-regression-tests) plus every testable row of the [push guard table](#push-guard). |
| 7 | A completed fold: no spec files, updated index, provenance, closed issues untouched | `spec_fold_check` spec for every refusal row. A `spec_fold_check --verify <hub path> <fold issue>` spec: no spec files, no index row, at least one footer with that exact (path, `#N`); the mode runs against the fold PR. `fakeGhBin` asserts no `issue edit` calls. The present-tense rewrite is a [manual acceptance check](#criterion-7-folded-content-is-rewritten-in-the-present-tense). |
| 8 | An unmigrated repository still receives the question | `spec_flow_prompt` spec with no repo config and no checklist Specs bullet: it prompts on `FakeTty` with `none` pre-selected. `KeyRegistryDefaults_spec` checks that the registry defaults equal the code fallbacks. |
| 9 | `ask_spec_flow: false` skips the question and names the flow and its source | `spec_flow_prompt` spec across tiers (`isolatedGlobalConfig`): `FLOW=` and `SOURCE=local\|repo\|global\|default`, and `FakeTty` is never read. |
| 10 | No TTY: a single `AskUserQuestion` with the same options | A shared example for both scripts: the `OPTION=` lines on exit `4` equal the options the `FakeTty` run rendered, for every resolver `reason` and the split context. |
| 11 | `auto-plan-issue` never prompts; it fails on `not_ready` | Spec on the resolver CLI path `auto-plan-issue` uses: `/dev/tty` is never opened (asserted with `FakeTty`), every `not_ready` reason is reported as `STATE=not_ready` with exit `0`, and only errors (bad arguments, a failed fetch, an unreadable hub or part) exit non-zero. `auto-plan-issue` itself fails on `not_ready`. |

Beyond the criteria, the [queue entry and pop](#queue-entry-and-pop) rows are tested in the `autoFixAllQueue*` and `push-issue-to-queue` specs, with `fakeGhBin` serving dependencies.

## Test locations

Each new command has its own spec and a routing spec for its shim. The exact paths under `core/spec/lib/` are not fixed here: the implementation issues place them, named by command.

| Command | Command spec | Shim spec |
| --- | --- | --- |
| Resolver | `core/spec/lib/...` | `core/spec/bin/<camelName>EngineDispatch_spec.js` |
| Push guard | `core/spec/lib/...` | `core/spec/bin/<camelName>EngineDispatch_spec.js` |
| `spec_dialogue` | `core/spec/lib/...` | `core/spec/bin/<camelName>EngineDispatch_spec.js` |
| `spec_flow_prompt` | `core/spec/lib/...` | `core/spec/bin/<camelName>EngineDispatch_spec.js` |
| `spec_fold_check` | `core/spec/lib/...` | `core/spec/bin/<camelName>EngineDispatch_spec.js` |

### Reused helpers

All under `core/spec/support/`:

- `dummies/FakeTty.js`
- `utils/fakeGhBin.js` (records `gh` calls)
- `utils/gitFixtureRepo.js`
- `utils/isolatedGlobalConfig.js`

### New fixtures

- **Git histories**, built with `gitFixtureRepo`: a spec never added, added then deleted, renamed, and a shallow clone.
- **Issue bodies**, served by `fakeGhBin`: pointer kept, dropped, changed, fenced, duplicate, invalid and absent.
- **Dependency responses**, served by `fakeGhBin`: open, `completed`, not planned, duplicate, cross-repo and a fetch failure.
- **Flow C golden fixture:** the recorded `gh` calls, captured **before** the change.

## Manual acceptance checks

These cover behaviour that lives only in skill prose.

### Criterion 3: the hub is read before planning

1. In a test repository, create a spec hub that lists at least two parts under `## Parts`.
2. Open an issue whose body carries a valid pointer to that hub.
3. Run `plan-issue` on the issue and watch the order of its reads.

Expected result: the hub and then every part are read before any planning question or plan text.

### Criterion 7: folded content is rewritten in the present tense

1. Open the PR of a fold issue.
2. For each `## Fold map` row with a destination, compare the destination section with the spec part it came from.
3. Check what was left out against [Fold the final state](fold.md#fold-the-final-state).

Expected result: the content is written in the destination's present-tense voice, describing how the system is. Nothing is pasted verbatim, and nothing from the drop list is carried over.
