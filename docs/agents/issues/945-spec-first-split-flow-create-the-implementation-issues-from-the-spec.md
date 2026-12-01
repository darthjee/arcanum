# Issue: Spec-first split flow: create the implementation issues from the spec

**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)

## Context
Parent epic: #938 (Spec-first split flow for `arcanum-split-issue`). This epic runs through the flow it introduces (Flow A). The full design decisions live in #938. This is the **implementation split** issue: it turns the finished spec into implementation issues.

## Task
- Run `/arcanum-split-issue` against this issue, using the finished spec as the source of truth. Start from #938's "Implementation breakdown (draft)" (13 items) and adjust it to whatever the enhancement issues changed.
- Each implementation issue carries the `**Spec hub:**` pointer line right after its H1.
- Create GitHub "blocked by" dependencies between the implementation issues in dependency order, and add every implementation issue as a blocker of the fold issue.
- Release constraint: the items that amend the `specs.md` contract, the split interview/config key, and the per-repo migration (items 1, 3a and 12 of the adjusted breakdown below) must merge before the 2.5.0 version bump, because they reshape the pending `arcanum/migrations/repos/next/001.sh` and `arcanum/migrations/repos/next/003.instructions.md`.

## Acceptance criteria
- Every non-`drop` row of the hub's `## Fold map` is covered by at least one implementation issue, or waived with a reason, as `reentrancy.md` ("Coverage") defines. `drop` rows are excluded from coverage.
- Every acceptance criterion in `acceptance.md` is owned by at least one implementation issue (see "Acceptance criteria per item").
- All implementation issues exist, carry the pointer, and have their dependencies set, including being blockers of the fold issue.
- Every item of the post-push checklist (see "Edge cases") is ticked.
- The status PR has merged (see "Status PR").

## Spec status
Once the implementation issues exist, set the hub's `Status` to `Implementing` and update the Status column of the spec's row in `docs/agents/specs.md`.

## Dependencies
Blocked by: the spec generation issue and all four enhancement issues. Blocks: the fold issue.

## Bootstrap
The spec-driven split defined in `reentrancy.md` doesn't exist yet: it is one of the implementation issues this issue creates. So this issue runs today's **normal** `/arcanum-split-issue 945`, and the user carries out by hand every part of the `reentrancy.md` contract the skill can't do yet:

| Contract piece | This run |
| --- | --- |
| Mode trigger and one-line mode notice | Not applicable: the normal split runs. |
| Readiness gate | Checked by hand before the split: the hub's `Status` is `Ready`, every listed part exists, and the generation and enhancement issues (#940–#944) are closed. |
| Inputs and breakdown hint | The split dialogue reads the hub, its parts and its `## Fold map`. #938's "Implementation breakdown (draft)" is only a hint, and the spec wins where they disagree. |
| Coverage table | Written by hand into the parent draft in `reentrancy.md`'s exact shape, naming the sub-issues by title. After the push, a manual body update replaces each title with its `#NNN`. A separate `## Acceptance coverage` table follows it (see "Coverage record"). |
| Recursion guard | Followed by hand: implementation issues only. No spec-generation, spec-enhancement, implementation-split or fold issues. |
| Pointer line in each sub-issue | Written by hand into each sub-issue draft, right after the H1. |
| Dependency links | Created by hand with `gh api` after the push: the confirmed order between the implementation issues, plus each implementation issue as a blocker of the fold issue #946. The fold-type-label check is skipped because that label doesn't exist yet. Instead, check that #946 is open and matches the hub's `**Folded by:**`. |
| `Status` → `Implementing` | Unchanged: the follow-up docs PR from this issue. |

**Accepted risk: pointer loss before the push guard exists.** Until the push guard (pointer preservation in body rewrites) merges, a body-rewriting skill (`discuss-issue`, `enhance-issue`, `auto-new-issue`, `auto-rewrite-issue`) run on an implementation issue could drop its `**Spec hub:**` line. The risk is accepted with no extra safeguard, because the same person runs every one of those rewrites and keeps the line by hand.

## Execution
This issue runs in two phases, and only the second goes through the automated pipeline:

1. **Manual phase (the user, interactively):** run `/arcanum-split-issue 945` and the bootstrap steps (see "Bootstrap"): the coverage tables, the `#NNN` update, the `gh api` links, and the post-push checklist. `auto-fix-issue` can't run an interactive split, so this phase is never automated.
2. **Pipeline phase:** once every item of the post-push checklist is ticked, the status PR (see "Status PR") goes through the normal plan → fix pipeline (`/auto-plan-issue 945`, then `/auto-resolve-issue 945`). That PR is a plain docs change.

The issue is never queued for `auto-fix-all`: it keeps its `Epic` label, so the pipeline phase is started by hand (see "Progress").

## Progress
**The manual phase is done.** Checked against GitHub on 2026-12-01:
- The split pushed all 13 implementation issues as sub-issues of #945.
- Every post-push checklist item holds:
  - each issue has the exact pointer on line 1 and its `**Implements:**` line on line 2;
  - each issue that owns criteria has the `acceptance:` link and one `(spec #N)` restatement per owned criterion;
  - #957, #959 and #969 carry the release-constraint line;
  - both coverage tables below name issues by `#NNN`, and #945's own pointer is intact.
- All 22 "blocked by" links between items match "Dependency order", and all 13 issues block #946.

Item → issue map:

| Item | Issue | Item | Issue |
| --- | --- | --- | --- |
| 1 Spec contract | #957 | 6 Spec consumption | #963 |
| 2 Canonical pointer | #958 | 7 Push guard | #964 |
| 3a Config keys and checklist wording | #959 | 8 Types and labels | #965 |
| 3b Flow question and Flow A/B sets | #960 | 9 "Blocked by" ordering | #966 |
| 4 Resolver | #961 | 10 Split reentrancy | #967 |
| 5 Shared dialogue | #962 | 11 Fold tooling | #968 |
| | | 12 Per-repo migration | #969 |

Item 12 (#969) is missing from the `## Coverage` and `## Acceptance coverage` tables on purpose. It covers only the `drop` row `migration.md` and owns no acceptance criterion, but it still blocks #946.

The manual queue order (see "Dependency order") as issue numbers: #957 → #959 → #969 → #958 → #965 → #966 → #961 → #964 → #968 → #962 → #960 → #963 → #967.

**What's left:** only the status PR (see "Status PR"). It's ready for the pipeline phase. #945 keeps its `Epic` label, because #957–#969 are its sub-issues. That means `push-issue-to-queue` refuses it and it is **never queued for `auto-fix-all`**. Run the pipeline by hand instead: `/auto-plan-issue 945`, then `/loop /auto-resolve-issue 945`. The plan should treat everything above "Status PR" as done and change only:
- the hub's `Status` line in `docs/agents/specs/spec-first-split-flow/specs.md` (`Ready` → `Implementing`);
- the spec's row in `docs/agents/specs.md`;
- the `Ready` → `Implementing` Status-check fix in `fold.md` and `testing.md`.

## Alternatives considered
- **Wait for item 10 (spec-driven split) and run the split automatically.** Rejected: item 10 is one of the issues this split creates, so waiting for it is circular, and the whole epic would stall.
- **Create the implementation issues by hand, without `/arcanum-split-issue`.** Rejected: it loses the split's local drafts, its native sub-issue links to #945, and its push-failure recovery (see "Edge cases").
- **Fold the manual steps into a one-off script.** Rejected: it would be throwaway code duplicating item 10. The post-push checklist and the read-only checks in "Testing strategy" are enough for a single run.

## Implementation breakdown (adjusted to the finished spec)
This is #938's "Implementation breakdown (draft)" adjusted to the finished spec. It is the starting proposal for the split dialogue. Every non-`drop` row of the hub's `## Fold map` is covered, and no waiver is needed.

| # | Item | Change from the draft | Covers fold-map rows | Acceptance criteria |
| --- | --- | --- | --- | --- |
| 1 | Spec contract in `docs/agents/specs.md` | Also defines the `## Fold map` table format (moved here from item 11), the hub fields `Status`, `Origin` and `**Folded by:**`, and the pipeline-spec status rules. | `fold.md` (the `docs/agents/specs.md` destination), `flows.md` (lifecycle and status) | — |
| 2 | Canonical pointer | Unchanged. | `pointer.md` | — |
| 3a | Split flow config keys and checklist wording | Split out of draft item 3, and the only part of it under the release constraint. The two keys `arcanum-split-issue.spec_flow` and `arcanum-split-issue.ask_spec_flow` in `shared/lib/config/keys.json` (with `KeyRegistryDefaults_spec`), the setup wizard's `split` section, the in-place amendment of `next/003.instructions.md`'s Specs bullet, and the matching `/init-claude` seed (`init-claude/setup_arcanum_split_issue.md`), following `interaction.md` ("Config keys") and `migration.md`. Blocked by item 1. | — (`interaction.md`'s Config keys row is `drop`) | 8 (registry defaults) |
| 3b | Split flow question and Flow A/B issue sets | Split out of draft item 3. The native-only `spec_flow_prompt` master script and its wiring into `arcanum-split-issue/steps/discuss.md`, the derived flow choice and resume handling, and the normal split producing the Flow A and Flow B issue sets, each carrying the pointer. It owns every issue template those sets use, including the fold-issue template (moved here from item 11). The draft's "persist the choice per issue" is dropped: the flow choice is derived, not stored. Blocked by items 2, 3a, 8 and 9. | `flows.md` (the three flows), `interaction.md` (flow choice persistence, the split's flow question) | 1, 2, 8, 9, 10 |
| 4 | Shared resolver | Also covers part-path confinement, the symlink rules, and git evidence including `renamed_to`. | `resolver.md` | 4, 5 |
| 5 | Shared dialogue | Implemented as `spec_dialogue.sh --context discuss\|plan\|split`, with the Fix and Repoint actions. Repoint pushes through the guard with `--allow-pointer-change`, so this item depends on item 7. | `dialogue.md` (options, rules), `interaction.md` (the resolver dialogue) | 5, 10 |
| 6 | Spec consumption in `discuss-issue`, `plan-issue`, `auto-plan-issue` | Unchanged. | `dialogue.md` (precedence rule, automation behaviour) | 3, 4, 11 |
| 7 | Pointer preservation in body rewrites (push guard) | Unchanged. The edge cases and tests come from `testing.md`. | `guard.md` | 6 |
| 8 | Canonical issue types and labels | Unchanged. | `flows.md` (the issue types) | — |
| 9 | "Blocked by" ordering | Unchanged. | `ordering.md` | 1 (no `blocked_by` calls in Flow C), 2 (the edges) |
| 10 | Split reentrancy | Fully defined by `reentrancy.md`: the mode trigger, pointer copy in a normal split, coverage, the recursion guard, dependency links, the readiness gate, and the implementation-split-label-without-pointer anomaly. Blocked by items 3b, 4, 5, 7, 8 and 9 (3b because the reentrant split skips 3b's question and forces Flow C, in the same `discuss.md` wiring). | `reentrancy.md` | 1 (the forced Flow C for a pointer-carrying issue) |
| 11 | Fold tooling | Narrowed to the native `spec_fold_check` command (preflight and `--verify`). The fold-issue template moved to item 3b, so nothing on the split path waits for this item. The fold itself is done by #946. | `fold.md` (preflight, procedure) | 7 (the `--verify` mode; the fold itself is #946) |
| 12 | Per-repo migration | The idempotent `next/` instructions migration for repositories that already have `docs/agents/specs.md` (created with `generate_next.sh --type instructions`), per `migration.md`. The `next/003` and `/init-claude` seed wording moved to item 3a. Blocked by items 1 and 3a. | — (`migration.md` is `drop`) | — |
| ~~13~~ | ~~Documentation~~ | **Dropped.** `docs/agents/architecture/spec-pipeline.md` and the `docs/agents/flow.md` content arrive through the fold (#946). Each item keeps its own skill docs and its `docs/agents/architecture/config-keys.md` Readers rows up to date. | — | — |

### Acceptance criteria per item
The "Acceptance criteria" column assigns the numbered criteria of [acceptance.md](docs/agents/specs/spec-first-split-flow/acceptance.md#acceptance-criteria) to the items that own them. The criteria are numbered in the order listed there, the same numbering `testing.md#acceptance-mapping` uses. Every criterion 1–11 has at least one owner. Items 1, 2, 8 and 12 own no criterion: their acceptance comes from their own spec parts. Criteria 1 and 2 belong mainly to item 3b, because a normal split's flow choice produces them. Item 9 owns the edge side of both (no `blocked_by` calls in Flow C, the exact edges in Flow A), and item 10 owns criterion 1 only for the forced Flow C on a pointer-carrying issue.

Each implementation issue that owns criteria carries them in two places:
- **Link:** its `**Implements:**` line ends with an `acceptance:` link to `acceptance.md` and the criterion numbers, e.g. `· acceptance: [acceptance.md](docs/agents/specs/spec-first-split-flow/acceptance.md#acceptance-criteria) #6`.
- **Restatement:** its own `## Acceptance criteria` section restates each owned criterion word for word, prefixed with its spec number, e.g. `- (spec #6) A body rewrite that would remove the pointer gets it re-inserted verbatim. …`. The issue's part-specific criteria follow.

The links stay valid for the whole implementation: `acceptance.md` is `drop` in the fold map, but the fold (#946) is blocked by every implementation issue. The restatement keeps each issue readable on its own after the fold removes the file.

The risks in `acceptance.md` are **not** carried into the implementation issues. Each risk's mitigation is already part of the design of its owning spec part.

### Coverage record
#945's body gets two tables. Both name the sub-issues by title at first, and #945 replaces each title with its `#NNN` after the push.

- **`## Coverage`** keeps `reentrancy.md`'s exact shape, `| Fold-map row | Covered by |`, so the fold issue (#946) and item 10 see the format they expect. It lists the non-`drop` fold-map rows only. `drop` rows (the hub's Goal/Scope/Open points, `interaction.md`'s Config keys, `migration.md`, `acceptance.md`, `testing.md`, `alternatives.md`) are left out, even where an item implements them (e.g. item 12 for `migration.md`). No row is waived.
- **`## Acceptance coverage`** is a separate table, `| Criterion (acceptance.md) | Owned by |`, with one row for each acceptance criterion 1–11 and the issues that own it. It isn't part of the `reentrancy.md` contract. It records the assignment from the "Acceptance criteria" column above.

```markdown
## Coverage
| Fold-map row | Covered by |
| --- | --- |
| `resolver.md` | Shared resolver |
| … | … |

## Acceptance coverage
| Criterion (acceptance.md) | Owned by |
| --- | --- |
| 6 Pointer drop re-inserted, change refused | Pointer preservation in body rewrites |
| … | … |
```

### Dependency order
The confirmed "blocked by" graph between the implementation issues. Every edge is a real direct dependency, including ones a chain already implies (e.g. 12 ← 1 as well as 12 ← 3a). The queue's pop check (item 9) looks only at direct blockers, so it stays correct even if issues close out of order. Every implementation issue is also a blocker of the fold issue #946.

| Item | Blocked by | Why |
| --- | --- | --- |
| 1 Spec contract | — | |
| 2 Canonical pointer | — | |
| 8 Types and labels | — | |
| 9 "Blocked by" ordering | — | |
| 3a Config keys and checklist wording | 1 | The `next/003` wording follows the amended contract. |
| 7 Push guard | 2 | Uses the pointer parser. |
| 4 Resolver | 1, 2 | Reads the hub's `Status` and `## Parts`, and parses the pointer. |
| 11 Fold tooling | 1, 2 | Needs the `## Fold map` format and `**Folded by:**`, and runs the open-pointer search. |
| 12 Per-repo migration | 1, 3a | The release chain. |
| 5 Shared dialogue | 4, 7 | Wraps the resolver, and Repoint pushes through the guard. |
| 3b Flow question and Flow A/B sets | 2, 3a, 8, 9 | Pointer, keys, type labels, edges. |
| 6 Spec consumption | 4, 5 | `auto-plan-issue` uses the resolver CLI, and discuss and plan use `spec_dialogue`. |
| 10 Split reentrancy | 3b, 4, 5, 7, 8, 9 | Skips 3b's question and forces Flow C in the same wiring, and uses the resolver, dialogue, guard, labels and links. |

That's 22 edges between items, plus 13 fold links. Grouped into tiers that can run in parallel: tier 0 is 1, 2, 8, 9; tier 1 is 3a, 4, 7, 11; tier 2 is 12, 5, 3b; tier 3 is 6, 10. The graph is acyclic (edge case 2).

**Manual queue order.** Until item 9 lands, `push-issue-to-queue`, `auto-fix-all` and `auto-resolve-issue` ignore the links, so the user queues the issues by hand in this order. The release chain comes first, then the rest in dependency order:

1 → 3a → 12 → 2 → 8 → 9 → 4 → 7 → 11 → 5 → 3b → 6 → 10

Item 9 lands early in this order, so the links are enforced for the rest of the queue.

## Labels
The canonical issue-type labels don't exist yet: item 8 defines them. This split uses **existing labels only**:
- Each implementation issue gets its kind label (`Feature`, `Refactor` or `Documentation`), plus the labels the normal split adds (e.g. `Spawned`).
- Once item 8 lands, its type labels apply to future epics only. This epic's issues (#940–#946 and the implementation issues) are **not** relabelled. This matches the spec's no-backfill stance, and the fold never modifies closed issues.
- Nothing in this epic needs the type labels. The spec-driven split, their only reader here (implementation-split trigger, fold-label check), is replaced by the manual bootstrap. `spec_fold_check` reads `**Folded by:**` and the pointer, not labels.

## Release constraint
Items 1 (spec contract), 3a (split flow config keys and checklist wording) and 12 (per-repo migration) must merge before the 2.5.0 bump, because they reshape the pending `arcanum/migrations/repos/next/001.sh` and `arcanum/migrations/repos/next/003.instructions.md`.
- Each of the three issues carries the line `**Release constraint:** must merge before the 2.5.0 bump.`
- They come first in the dependency order: item 1 has no blockers, item 3a is blocked by item 1, and item 12 is blocked by items 1 and 3a. Item 3b isn't release-constrained, so it doesn't hold up the 2.5.0 bump.
- No release-tracking issue is created. Before bumping, the user checks that the three issues are closed.
- If one slips, `migration.md`'s rule applies: the shipped `next/001` / `next/003` are replaced by a follow-up migration in the next version, never edited in place.

## Status PR
After the split has pushed every implementation issue, the "blocked by" links have been created, and the `## Coverage` and `## Acceptance coverage` titles have been replaced with issue numbers, this issue's own docs PR (which closes #945):
- sets the hub's `Status` to `Implementing`, and the Status column of the spec's row in `docs/agents/specs.md`, in the same PR (per `flows.md`, "Pipeline-spec status");
- **fixes a spec defect** in the same PR: `fold.md` (the `spec_fold_check` Status check) and `testing.md` (its test row) require the hub's `Status` to be `Ready` at fold time. But the lifecycle is `Ready` → `Implementing` (set here) → fold, so the preflight would always refuse. Both are changed to require `Implementing`. The `Ready` checks in `reentrancy.md` and `resolver.md` stay as they are, because they gate the split, not the fold.

The fix rides along here instead of in a new enhancement issue, which would move the hub back to `Drafting` and block the split behind a one-word change. It lands before item 11 (`spec_fold_check`) is implemented from it.

## Scope
**In:**
- Running the normal `/arcanum-split-issue 945` and carrying out the bootstrap steps by hand (see "Bootstrap").
- Creating the 13 implementation issues, each with the pointer line, the labels (see "Labels") and, for items 1, 3a and 12, the release-constraint line.
- The `## Coverage` and `## Acceptance coverage` tables in this issue's body, and the update that replaces titles with `#NNN`.
- The "blocked by" links between the implementation issues, and from each implementation issue to the fold issue #946.
- The status PR, including the `fold.md`/`testing.md` fix (see "Status PR").

**Out:**
- Implementing any item. Each implementation issue does its own.
- Any other spec change. A design gap found during the split aborts it, following `reentrancy.md` (open a spec enhancement issue, then re-run the split once it closes). It is never folded in here.
- Relabelling or backfilling pointers on #938 and #940–#944.
- #939 (spec consumption in `auto-fix-issue`), which stays its own epic.
- The fold itself (#946).
- Changes to `arcanum-split-issue`. Its spec-driven mode is item 10.

## Backward compatibility
The split changes no code. But it creates artifacts before the code that understands them exists:

| Artifact | Today's tooling | Handling |
| --- | --- | --- |
| `**Spec hub:**` pointer line | `discuss-issue`, `plan-issue` and `auto-plan-issue` treat it as plain text until item 6 lands, so a plan written before then can ignore the spec. | Each implementation issue also carries an `**Implements:**` line right after the pointer, linking the spec parts/sections it implements, e.g. `**Implements:** [resolver.md](docs/agents/specs/spec-first-split-flow/resolver.md)`. Any planner reading the body then knows exactly which files to read. The line matches the issue's rows in the `## Coverage` table, plus any `drop` part it implements (e.g. `migration.md` for item 12) and its tests and acceptance links. |
| "Blocked by" links | `push-issue-to-queue`, `auto-fix-all` and `auto-resolve-issue` ignore them until item 9 lands. | Accepted risk: the user queues the issues by hand, in the manual queue order (see "Dependency order"). |
| Hub `Status: Implementing` | Nothing reads it until `spec_fold_check` (item 11). | None. |

Pointer loss from body rewrites before the push guard (item 7) exists is the accepted risk noted under "Bootstrap".

## Edge cases
| # | Case | Handling |
| --- | --- | --- |
| 1 | The sub-issue push fails partway | Follow the split's own recovery: check GitHub first (a reported failure can be a false negative), then run `create_sub_issue.sh` on each failed file. Never re-run `push_sub_issues.sh`, which would create the sub-issues that already succeeded a second time. No manual step (post-push checklist, coverage numbers, links) starts until `finish.sh` has run, meaning all 13 issues exist. If recovery stops, the split ends as failed with its drafts kept; finish later with `create_sub_issue.sh`, then the manual steps. The parent draft (with its title-based `## Coverage` table and pointer) is already on GitHub by then, which is harmless. |
| 2 | The dependency order entered by hand has a cycle | Check that the confirmed order is acyclic before creating any link. The dependency table in the split's confirm step is the only source for the `gh api` calls. |
| 3 | The normal split leaves out or moves an issue's pointer or `**Implements:**` line | Post-push checklist (below). Fix by hand before creating links. |
| 4 | The manual coverage-table update drops #945's own pointer (no push guard yet) | Edit only the `## Coverage` and `## Acceptance coverage` sections, then re-check #945's pointer line. |
| 5 | A `gh api` link call fails | List it and re-run it. This issue isn't done until every link exists. `spec_fold_check`'s open-pointer check is a later backstop for missing fold links. |
| 6 | #946 is closed, or doesn't match the hub's `**Folded by:**` | Stop before creating fold links (see "Bootstrap"). |
| 7 | The dialogue finds a design gap that won't be waived | Abort per `reentrancy.md` (see "Scope"). |

### Post-push checklist
Run once `finish.sh` has run. It stands in for the push guard and the spec-driven split:
- [ ] Every implementation issue's body has the exact `**Spec hub:**` line right after its H1, followed by its `**Implements:**` line.
- [ ] Every implementation issue that owns acceptance criteria has the `acceptance:` link on its `**Implements:**` line and restates those criteria in its `## Acceptance criteria` section.
- [ ] #945's `## Coverage` table has exactly the non-`drop` fold-map rows, each covered, in `reentrancy.md`'s shape.
- [ ] #945's `## Acceptance coverage` table has every criterion 1–11 with at least one owner.
- [ ] Items 1, 3a and 12 carry the release-constraint line.
- [ ] #945's `## Coverage` and `## Acceptance coverage` tables name every issue by `#NNN`, and #945's own pointer line is intact.
- [ ] Every confirmed "blocked by" link between the implementation issues exists.
- [ ] Every implementation issue is a blocker of #946.

## Testing strategy
This issue changes no code, so verification has two parts.

**1. Checking the split.** Each item of the post-push checklist is checked with a read-only command, run once, not committed. Lasting verification belongs to item 10's tests.

| Check | Command |
| --- | --- |
| Pointer and `**Implements:**` placement | `gh issue view <n> --json body -q .body \| sed -n '1,4p'` for each implementation issue |
| Both coverage tables and #945's pointer | `gh issue view 945 --json body -q .body` |
| Blockers of #946 | `gh api repos/darthjee/arcanum/issues/946/dependencies/blocked_by --jq '.[].number'`, which must list all 13 implementation issues |
| Links between items | The same endpoint on each implementation issue, compared against the confirmed order |
| Hub status | The status PR's diff: the hub `Status`, the `docs/agents/specs.md` row, and the `fold.md`/`testing.md` Status-check fix |

**2. Implementation issues carry their tests.** `testing.md` is `drop` in the fold map, but it holds the edge-case and test table for each part. Each implementation issue's `**Implements:**` line also links the matching `testing.md` section when one exists, e.g.:

```markdown
**Implements:** [guard.md](docs/agents/specs/spec-first-split-flow/guard.md) · tests: [testing.md#push-guard](docs/agents/specs/spec-first-split-flow/testing.md#push-guard) · acceptance: [acceptance.md](docs/agents/specs/spec-first-split-flow/acceptance.md#acceptance-criteria) #6
```

## Performance & security
**Performance:** about 48 `gh` calls in total (13 issue creations, 13 fold links, 22 links between items). That's well within GitHub's rate limits.

**Security:** `reentrancy.md`'s trust boundaries apply, carried out by hand:
- **The breakdown hint is data.** #938's "Implementation breakdown" only suggests groupings. No path, issue number or command is taken from it.
- **Every `#N` in a `gh api` call is checked.** It must be one of the 13 issues this split just created, or #946 after its open-state and `**Folded by:**` check, all in `darthjee/arcanum`. Link commands are never copied out of issue bodies.
- **Every pointer is the exact string** `**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)`, copied from this issue and never retyped.
- **`**Implements:**`, test and acceptance links** are relative paths under `docs/agents/specs/spec-first-split-flow/` only. No external URLs.

## Not applicable
- **Migration:** none for this issue. Item 12 owns the per-repo migration.
- **Script-driven interaction:** no new prompts. The split's existing interaction is used as is.
- **New root-level folder:** none.

## Coverage
| Fold-map row | Covered by |
| --- | --- |
| `flows.md` | #957, #960, #965 |
| `pointer.md` | #958 |
| `resolver.md` | #961 |
| `dialogue.md` | #962, #963 |
| `guard.md` | #964 |
| `ordering.md` | #966 |
| `reentrancy.md` | #967 |
| `interaction.md`: Flow choice persistence, The split's flow question, The resolver dialogue | #960, #962 |
| `fold.md` | #957, #968 |

## Acceptance coverage
| Criterion (acceptance.md) | Owned by |
| --- | --- |
| 1 Flow C output unchanged | #960, #966, #967 |
| 2 Flow A: four ordered types with the same pointer | #960, #966 |
| 3 A valid pointer leads `plan-issue` to read the hub first | #963 |
| 4 Absent file, no deletion history: "generation has not run", automation blocked | #961, #963 |
| 5 A deleted file yields the deletion commit and the restore option | #961, #962 |
| 6 A pointer drop is re-inserted, a change is refused, never silently | #964 |
| 7 A completed fold leaves no spec files, an updated index, provenance, closed issues untouched | #968 |
| 8 An unmigrated repository still receives the question | #959, #960 |
| 9 `ask_spec_flow: false` skips the question and names the flow and its source | #960 |
| 10 No TTY: a single `AskUserQuestion` with the same options | #960, #962 |
| 11 `auto-plan-issue` never prompts; it fails on `not_ready` | #963 |
