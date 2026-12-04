# Issue: Spec-first split flow: canonical issue types and labels

**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)
**Implements:** [flows.md#the-three-flows](docs/agents/specs/spec-first-split-flow/flows.md#the-three-flows), [specs.md#open-points](docs/agents/specs/spec-first-split-flow/specs.md#open-points)

## Description
Part of #945, the implementation split of the spec-first split flow (epic #938). The linked spec sections are the source of truth: the spec wins on technical detail, this issue on scope.

Name and create the canonical issue-type labels for the spec pipeline: generation, enhancement, implementation split, implementation and fold. Naming them resolves the hub's open point, which it leaves to #938's implementation item 8. Then provide the registry and the applier that the split uses to set them. Existing issues are not relabelled (no backfill).

Likely agents: node, scripter, skill-writer.

## Dependencies
- **Blocked by:** none.
- **Blocks:** Spec-first split flow: split flow question and Flow A/B issue sets (#960); Spec-first split flow: split reentrancy (spec-driven implementation split) (#967); #946 (fold).
- #945 creates the "blocked by" links after the push.

## Problem
- The spec refers to "the implementation-split type label" and "the fold type label" but never names them. `reentrancy.md` deliberately never writes their literal names. #960 (applying the labels), #967 (mode trigger) and #968 (fold-label check) all need a canonical name list, and none exists yet.
- `spawn_issue` copies a parent's labels onto each sub-issue, except pipeline tags. Without a change, a Flow A implementation-split issue would pass its type label to every implementation issue it creates. That breaks the `reentrancy.md` rule: "an implementation issue does not carry the implementation-split type label".
- GitHub label names are case-insensitive. Bare names such as `Enhancement` would collide with the default `enhancement` label that this repository, like most repositories, already has.

## Expected Behavior
Five permanent type labels, one per type that `interaction.md` lists. All share the `Spec ` prefix and one teal colour family that no existing label uses:

| Type | Label | Colour |
| --- | --- | --- |
| Generation | `Spec Generation` | `055961` |
| Enhancement | `Spec Enhancement` | `0e7c86` |
| Implementation split | `Spec Split` | `1a9aa6` |
| Implementation | `Spec Implementation` | `5fc4cf` |
| Fold | `Spec Fold` | `a5e3e9` |

- **Which issues carry them:** all five types get a label (the spec wins over #938 item 8's list of four).
  - `Spec Implementation` goes only on implementation issues that a Flow B split or a spec-driven (reentrant) split creates.
  - Flow C issues get none.
  - Sub-issues of a further, ordinary split of an implementation issue get none either: that split is forced to Flow C. They inherit the pointer but not the label.
- **Lifetime:** permanent, like `Epic` and `Spawned`. A type label is set once, when the split pushes the issue. No skill removes or swaps it, and closed issues keep it.
- **Not inherited:** a sub-issue never inherits a type label, on either spawn path.
- **Naming the open point:** the spec parts keep referring to "the implementation-split type label" and "the fold type label" without literal names. The names are documented once, in the durable docs.

### Acceptance criteria
- The five type labels exist in this repository with the names and colours above.
- They are documented in `docs/agents/architecture/issue-tags.md`, and the hub's open point is marked resolved in `specs.md`.
- `SpecTypeLabels` is the single native source of truth, and the shell mirror matches it (parity test).
- The applier applies a type label idempotently, creating the label on demand when it is missing, and the split (#960) can call it.
- Sub-issues never inherit a type label, on either spawn path.
- New repositories get the labels from `/init-claude`, and existing ones from the `next/` migration.
- No existing issue is relabelled.

## Solution

### In scope
- **Registry:** a single native source of truth, `core/lib/utils/spec-hub/SpecTypeLabels.js`, next to the pointer parser from #958. It maps each type key (`generation`, `enhancement`, `implementation_split`, `implementation`, `fold`) to its label name and colour, and offers:
  - `labelFor(type)`;
  - `isTypeLabel(name)`, case-insensitive;
  - `typesOf(labels)`.
- **Shell mirror:** the label names are mirrored on the shell side for `arcanum/_lib/spawn_issue_shell.sh`. A parity test keeps the two lists in sync, as `Tags.js` / `tags.sh` already do.
- **Not pipeline tags:** the five labels are **not** added to `Tags.js` / `tags.sh`. They are not pipeline states, and adding them would leak them into `monitor-issues` state and tag logic.
- **Applier:** an idempotent helper that applies a type label to an issue.
  - It ensures the label exists first. If an existing label matches case-insensitively, it reuses that spelling and never recolours it. Otherwise it creates the label with the canonical colour.
  - It then adds the label, and adding a label the issue already has counts as success.
  - It calls `gh label list` at most once per batch.
  - #960's post-push step calls it with the type stored in the sidecar manifest. That is the wiring into the split's label handling.
- **Spawn strip:** both spawn paths drop the five type labels from the labels carried over from the parent, in the same way they drop pipeline tags:
  - native: `core/lib/utils/issue/LabelApplicator.js`;
  - shell: `arcanum/_lib/spawn_issue_shell.sh`.
- **Provisioning:**
  - add the five `name:colour` pairs to `DEFAULT_LABEL_PAIRS` in `init-claude/scripts/lib/label_config.sh`, for new repositories;
  - add a script migration for existing ones (see "Migration").
- **Documentation:**
  - a "Spec type labels" section in `docs/agents/architecture/issue-tags.md`, with the table, the rule that the labels are not inherited, and the fact that they are permanent;
  - in the hub (`specs.md`), mark the open point "Canonical issue-type label names" resolved, pointing at that section.

### Out of scope
- Applying the labels during a split, the sidecar manifest, and the Flow A/B issue templates (#960).
- The consumers of the registry (#967 / #968):
  - the mode trigger;
  - the "label without pointer" anomaly;
  - the fold-label check on `**Folded by:**`.
- "Blocked by" edges (#966).
- Backfilling existing issues, including the bootstrap issues #940–#946, which were created before these labels existed.

### Migration
A **script** migration under `arcanum/migrations/repos/next/`, created with `arcanum/migrations/generate_next.sh --type script`. It is modelled on `0.17.2/001.sh` (`Spawned`):
- It creates the five labels, or edits a case-insensitive match to the canonical name and colour.
- It upserts the `name:colour` pairs into `.claude/state/init-claude-config.json` when that file exists.
- It is skippable, idempotent and silent (adding labels is additive), with no `/dev/tty` prompt.
- It is separate from #969's instructions migration (the `specs.md` lifecycle sections). Because the applier creates missing labels on demand, skipping it never breaks the split.

### Edge cases
- **A label missing in the repository** (for example, the migration was skipped): the applier creates it on demand with the canonical colour. The split never fails because a label is missing.
- **A label already present with a different colour or case:** it is reused as is, never recoloured or renamed. Lookups are case-insensitive.
- **A label renamed by hand** (for example `Spec Fold` → `Folding`): the renamed label is no longer a type label. Consumers treat the issue as unlabelled, and the next applier run creates the canonical label again. This is documented, not guarded.
- **An issue carrying two type labels:** this issue does not validate it. `typesOf` returns all of them, and each consumer checks only the label it needs. A split never produces this case.
- **Label creation or application fails (`gh` error):** the applier reports it and the caller decides. #960's post-push step is idempotent and can be re-run.
- **A parent's label fetch fails during spawn:** unchanged. It falls back to `Spawned` only, so no type label can leak.

### Backward compatibility
- Flow C output is unchanged: no type label is ever applied.
- The spawn strip removes only the five new labels, which no existing issue carries, so current carry-over is unaffected.
- No existing issue is relabelled, either by the migration or by any skill.

### Alternatives considered
- **GitHub's native Issue Types:** rejected. They exist only for organisation-owned repositories, while arcanum and most consumer repositories are user-owned, and they need org-admin setup that arcanum cannot provision.
- **A type marker in the body, or a state-file entry:** rejected by the spec (`interaction.md`). The flow is derived, not stored, and a second marker can drift.
- **Registering the labels as pipeline tags, to get the spawn strip for free:** rejected. It mixes "type" with "state" and changes the `monitor-issues` state output.
- **Bare names (`Enhancement`, `Fold`, …):** rejected because of the collision with `enhancement` and because they are ambiguous outside the spec flow.
- **`Spec: ` or `type/` namespaced names:** rejected in favour of the shorter `Spec ` prefix (confirmed with the user).

### Testing strategy
- **`SpecTypeLabels` unit specs:** the mapping, case-insensitive `isTypeLabel`, and `typesOf`.
- **Applier specs under `fakeGhBin`:**
  - it creates a missing label with the canonical colour;
  - it reuses an existing label with a different case or colour, with no `label create` or `label edit`;
  - it is idempotent on re-run;
  - it surfaces `gh` failures.
- **Spawn strip specs:**
  - `LabelApplicator`: a parent carrying `Spec Split`, pipeline tags and a normal label yields a sub-issue with the normal label and `Spawned`, and no type label;
  - the matching shell spawn test;
  - a shell/native parity test for the name list.
- **`label_config.sh` test:** the five pairs are in the defaults and valid.
- **Migration spec**, modelled on `migrationsEpicLabel_spec.js`: it creates the labels when they are missing, normalises a case-insensitive match, does nothing on re-run, and upserts the init-claude config.

### Other concerns
- **Interaction:** no user prompts, either in the applier or in the migration.
- **Performance:** at most one `gh label list` per applier batch, plus one `label create` per missing label.
- **Security:** label names and colours are constants from the registry, never taken from issue bodies or user input. `gh` is called with argv arrays.
- **Root folder:** none added.

## Benefits
- #960, #967 and #968 share one source of truth for the type labels instead of each hard-coding names.
- Flows remain derivable from labels plus the pointer, with no extra stored state.
- Type labels can never leak to sub-issues, which keeps the reentrancy rule safe.
- The labels exist in every repository (seed + migration), and the applier creates any that are missing, so the split never fails on a missing label.
