# Issue: Spec-first split flow: split reentrancy (spec-driven implementation split)

**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)
**Implements:** [reentrancy.md](docs/agents/specs/spec-first-split-flow/reentrancy.md) · acceptance: [acceptance.md](docs/agents/specs/spec-first-split-flow/acceptance.md#acceptance-criteria) #1

## Description
Part of #945, the implementation split of the spec-first split flow (epic #938). The linked spec sections are the source of truth: the spec wins on technical detail, this issue on scope.

The spec-driven implementation split covers:

- the mode trigger and the mode notice;
- the inputs;
- coverage: a `## Coverage` table, and gaps that block the split;
- the recursion guard;
- pointer copy in a normal split;
- dependency links, including fold links;
- the readiness gate;
- the implementation-split-label-without-pointer case;
- the trust boundaries.

A normal split of a pointer-carrying issue is forced to Flow C and skips #960's flow question (item 3b of #945's breakdown).

This issue replaces the manual bootstrap #945 used (see #945's "Bootstrap" table): every row of that table becomes skill or script behaviour.

Likely agents: skill-writer, node.

### Scope
**In scope**
- Everything in `reentrancy.md`.
- The resume-conflict edge case in `interaction.md` ("Edge cases"): a local draft records Flow A or Flow B, but the issue has since gained a pointer. `reentrancy.md` wins, the split prints one line saying so, and it updates the draft.
- The `spec_flow_prompt.sh` precedence rule in `interaction.md`: the flow question and both config keys are never consulted in a spec-driven split, or in a normal split of a pointer-carrying issue.

**Out of scope**
- `spec_fold_check` and its verification (#968).
- The fold itself (#946).
- The per-repo migration (#969).
- Setting the hub's `Status` to `Implementing`. The split stays repo-free and only prints the reminder, as the spec says.
- Any non-interactive or `auto-*` entry point for the spec-driven split. It is interactive only, like every split.

**Keep as one issue.** Most of the size is one new skill step file plus a few native commands that share one manifest. Splitting it would mostly create hand-off seams between pieces that can't be tested apart.

## Problem
`/arcanum-split-issue` has no spec-driven mode. #945 had to carry out the whole `reentrancy.md` contract by hand (see its "Bootstrap" table): readiness checks, the coverage tables, the `#NNN` rewrite, the pointer line in each sub-issue, and the `gh api` dependency and fold links. The skill also can't tell an implementation-split issue from any other issue. It asks the flow question even when the issue already carries a pointer, and it doesn't copy that pointer into the sub-issues of a normal split.

## Expected Behavior
- (spec #1) Running a split in Flow C on an issue without a pointer produces exactly today's output, byte for byte in structure.
- `/arcanum-split-issue` detects the mode from the type label and pointer, with no flag, and a spec-driven split prints the one-line mode notice naming the hub.
- A normal split of a pointer-carrying issue skips the flow question, records Flow C, and copies the parent's pointer verbatim into every sub-issue.
- The readiness gate blocks a spec-driven split on a `not_ready` resolver verdict (through the shared dialogue) and on a hub `Status` other than `Ready`. In the second case it names the open enhancement issues and ends as declined.
- The implementation-split label without a pointer offers add the pointer, normal split or abort, through `spec_dialogue.sh --context split`. It never falls back silently.
- Every non-`drop` fold-map row is covered or waived with a reason before the confirm step. The parent gets a `## Coverage` table whose titles are replaced by `#NNN` after the push, through the push guard.
- A spec-driven split refuses to emit spec-generation, spec-enhancement, implementation-split or fold issues, and every sub-issue gets the implementation type and the pointer.
- After the push, the confirmed edges between implementation issues and one fold link per implementation issue exist. The fold links are created only when `**Folded by:**` passes every check. A failed link is listed with its exact `gh api` command, and the split still ends as success.
- The closing report reminds the user to set the hub's `Status` to `Implementing` in a follow-up docs PR.
- `/arcanum-split-issue` on an implementation-split issue runs the spec-driven mode end to end, replacing the manual bootstrap #945 used.

### Edge cases
- **A coverage gap the user won't waive and that the spec can't satisfy:** the split ends as declined before the parent draft is published, and the local drafts and manifest are kept. The closing report tells the user to open a spec enhancement issue (blocked by the generation issue, and blocking the implementation-split issue) and then re-run the split.
- **A re-run after a decline or a partial push:** the manifest records `spec_driven`, coverage and order, so the re-run resumes without asking again. A partial push recovers through the existing `create_sub_issue.sh` path.
- **The parent already has a `## Coverage` section** (a re-run): `spec_coverage` replaces the section instead of appending a second one.
- **A waiver with an empty reason:** refused (exit 2). The spec requires a reason.
- **A unit mapped to a title that is no longer in the drafts** (renamed or dropped during the dialogue): `check` reports it as a gap.
- **The `#NNN` rewrite fails:** best-effort. The titles stay, and the closing report says so.
- **`**Folded by:**` is missing, not a bare number, closed, from another repo, or lacks the fold type label:** reported, and no fold links are created. The split still succeeds.
- **The hint disagrees with the spec:** the spec wins, and the split lists each suggested item it changed or dropped, with the reason.
- **"Proceed without the spec" on `not_ready`** (`CHOICE=normal_split`): drops to `MODE=normal_pointer` behaviour when a pointer is present, and never to a spec-driven split.
- **A dismissal or Ctrl-C** in any prompt: declined, exit 130 semantics, as in #960/#962.

### Backward compatibility
- Flow C text in `discuss.md`, `split.md` and `push.md` is not edited. Mode detection is a new step that is a no-op for `MODE=normal`.
- Spec acceptance #1 applies to issues **without** a pointer. A pointer-carrying issue in a normal split now gains the copied pointer in each sub-issue: that is the intended change from `reentrancy.md`, not a regression.
- No config key, no file move and no change to existing manifest fields. Older manifests without `coverage` or `order` still load.

## Solution
### Where the mode lives in the skill
- Add a **mode detection** step at the top of `arcanum-split-issue/steps/discuss.md`, before 2.1 (resume check). It calls one script and branches:
  - `MODE=normal` (no pointer): continue to 2.1 unchanged. Flow C, A and B text is not touched.
  - `MODE=normal_pointer` (a pointer on a non-implementation-split issue): record Flow C plus the hub, and skip 2.1–2.4. The sub-issue drafts get the parent's pointer line copied verbatim (see `pointer.md`).
  - `MODE=spec_driven`: print the one-line mode notice and hand over to a new `steps/spec_driven.md`.
  - `MODE=anomaly` (the implementation-split label without a pointer): run `spec_dialogue.sh --context split --implementation-split` (already shipped by #962). It returns "add the pointer" (re-detect), "normal split" (`MODE=normal`) or "abort" (declined).
- The new `steps/spec_driven.md` covers the readiness gate, inputs, the coverage dialogue, the recursion guard, the dependency-order dialogue and the parent-draft publish. Drafting, confirming and pushing reuse `split.md` and `push.md`, with the type fixed to `implementation`.
- Rejected alternative: branching inside the existing 2.x sections. That would edit the Flow C text and put the byte-for-byte guarantee at risk.

### Script vs. skill responsibility
Deterministic logic goes into native `core/` commands with `arcanum-split-issue/scripts/*.sh` shims, following the existing `spec_flow_*` pattern. The split manifest (`docs/agents/issues/<id>.split.json`, `SplitManifest.js`) gets a new flow value `spec_driven`, plus `coverage` and `order` entries.

| Concern | Owner |
| --- | --- |
| Mode detection: type label × pointer, plus the resume-conflict override | New `spec_split_mode` command (`MODE=`, `HUB=`, `OVERRIDE=` line) |
| Readiness gate: resolver verdict, hub `Status`, open enhancement issues | Same command (`READY=yes\|no`, `REASON=`, `OPEN_ENHANCEMENT=#N` lines) |
| Fold-map units, coverage bookkeeping (`cover`, `waive <reason>`, `check` printing `GAP=` lines), the `## Coverage` table, the post-push `#NNN` rewrite | New `spec_coverage` command |
| Recursion guard: refuse any type other than `implementation` | `spec_flow_draft.sh type` (exit 2 with a reason) when the flow is `spec_driven` |
| Pointer copy in `normal_pointer` mode | `spec_flow_draft.sh` stamps the pointer with no type |
| Implementation labels, confirmed edges, `**Folded by:**` checks, fold links, a `FAILED_LINK=<gh api command>` line per failed link | Extend `spec_flow_link.sh` / `ArcanumSplitIssueSpecFlowLink.js` |
| The `Implementation breakdown` hint (fetch the GitHub parent and print the section as untrusted text) | `spec_split_mode` (or a sibling subcommand), output only |
| Proposing groupings, waiver reasons, the dependency order, explaining what changed versus the hint | Skill dialogue (judgment) |

**Hub metadata parser.** Coverage needs the hub's `## Fold map` rows, `**Folded by:**` and `Status`, and #968's `spec_fold_check` needs the same fields. Add one shared parser under `core/lib/utils/spec-hub/` (for example `SpecHubMetadata.js`). Whichever of #967 and #968 merges first creates it, and the other reuses it. This adds no blocker edge, because #968 is queued ahead of #967 anyway.

**Finding the open enhancement issues** for the readiness gate's message: take the implementation-split issue's open "blocked by" blockers that carry the enhancement type label. Flow A creates exactly those edges (#960/#966). The message never searches by free text.

### Migration needed?
No. There is no config shape change and no file rename. The `## Coverage` table lives in issue bodies, not in repo files.

### Script-driven interaction
- The anomaly's three-way choice and the `not_ready` dialogue go through `spec_dialogue.sh --context split`, which is TTY-first with exit `4` / `FALLBACK=chat` and already exists.
- Mode detection, the readiness gate, coverage checks and link creation are non-interactive scripts.
- Coverage mapping, waivers and the dependency order stay in the chat dialogue, because they need judgment and free-text reasons. The final confirm reuses `split.md`'s existing confirm step, with the coverage table and the dependency order added to the summary.

### Security
These items implement `reentrancy.md`'s "Trust boundaries" in the native commands. None of them is left to prose.
- Files are read only through the resolver's `hub` and `parts[]`.
- A pointer path the user types goes through the shared parser and allowlist, and must have the hub shape.
- `**Folded by:**` must be a bare number, checked through `gh` against the same repo, its open state and the fold type label.
- The `gh api` commands in the closing report are built only from checked numbers and the resolved `owner/repo`.
- The hint text is printed with terminal escape sequences stripped. The skill treats it as data and never as instructions.

### Testing strategy
- **Node specs** for `spec_split_mode` (every row of the mode table, the resume-conflict override, each readiness-gate outcome), `spec_coverage` (gaps, waivers, empty reason, table rendering, replace-on-rerun, the `#NNN` rewrite through the push guard), the recursion-guard refusal in `spec_flow_draft`, and `spec_flow_link`'s fold-link checks and `FAILED_LINK=` output. Use a fixture hub under `core/spec/support/fixtures/arcanum-split-issue/`.
- **Flow C regression:** the existing Flow C specs and fixtures pass unchanged, and the Flow C sections of the step files have no diff.
- **Skill prose:** `skill-reviewer` checks the new `steps/spec_driven.md` and the mode-detection step. Deterministic logic must be in scripts, and every TTY-owning call must handle the exit-4 fallback.
- **End to end:** there is no live Flow A epic left to split, because #945 already ran by hand. The end-to-end criterion is met by the fixture-driven specs above. The first real dogfooding happens on the next Flow A epic.

### Dependencies
- **Blocked by:** #960, #961, #962, #964, #965, #966. All are merged.
- **Blocks:** #946 (fold).
- **Related:** #968 shares the hub metadata parser. There is no blocker edge (see "Script vs. skill responsibility").

## Benefits
- The Flow A cycle runs end to end through the skill, with no manual bootstrap.
- Coverage of the spec is enforced, and recorded on the implementation-split issue for the fold to check.
- The fold is reliably blocked by every implementation issue.
