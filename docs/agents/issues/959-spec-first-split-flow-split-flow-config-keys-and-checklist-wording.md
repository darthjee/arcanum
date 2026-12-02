# Issue: Spec-first split flow: split flow config keys and checklist wording

**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)
**Implements:** [interaction.md#config-keys](docs/agents/specs/spec-first-split-flow/interaction.md#config-keys), [migration.md](docs/agents/specs/spec-first-split-flow/migration.md) · tests: [testing.md#interaction](docs/agents/specs/spec-first-split-flow/testing.md#interaction) · acceptance: [acceptance.md](docs/agents/specs/spec-first-split-flow/acceptance.md#acceptance-criteria) #8
**Release constraint:** must merge before the 2.5.0 bump.

## Description

Part of #945, the implementation split of the spec-first split flow (epic #938). The linked spec sections are the source of truth: the spec wins on technical detail, this issue on scope.

Register `arcanum-split-issue.spec_flow` (enum `specs-first|specs-inline|none`, default `none`) and `arcanum-split-issue.ask_spec_flow` (boolean, default `true`) in `shared/lib/config/keys.json`, with `KeyRegistryDefaults_spec` keeping the defaults equal to the code fallbacks. Add the setup wizard's `split` section. Amend `arcanum/migrations/repos/next/003.instructions.md`'s Specs bullet in place, and the matching `/init-claude` seeds (the native and shell docs-structure seeds; see Scope): the repository checklist is guidance only, and opting out is `ask_spec_flow: false`. Add the keys' Readers rows to `docs/agents/architecture/config-keys.md`.

Likely agents: shared (`keys.json`), client (setup wizard), skill-writer (`next/003`, `/init-claude` seed).

### Dependencies

- **Blocked by:** Spec-first split flow: spec contract in docs/agents/specs.md.
- **Blocks:** Spec-first split flow: per-repo migration for existing docs/agents/specs.md; Spec-first split flow: split flow question and Flow A/B issue sets; #946 (fold).
- The "blocked by" links are created by #945 after the push.

## Problem

The spec-first split flow needs a config-driven default for the split's flow question and a way to skip it. Today there is no registry entry or setup prompt for either. The repository split checklist's Specs bullet, in the unreleased `next/003` migration and the `/init-claude` seeds, still implies the checklist decides whether specs come first. Under the spec, the checklist is guidance only and opting out is config-only.

## Expected Behavior

- (spec #8) A consumer repository that has not migrated still receives the new question from the skill.
- Both keys are registered with the types, values, defaults and tiers in `interaction.md`, and the setup wizard's `split` section prompts for them.
- `next/003.instructions.md` and the `/init-claude` seed carry the amended wording, and no migration writes either key.
- `KeyRegistryDefaults_spec` passes with Node cases for both keys, backed by the new reader's exported defaults.
- The Specs bullet is byte-identical in `next/003.instructions.md`, the native seed and the shell seed.

## Solution

### Scope

**In scope:**
- Register both keys in `shared/lib/config/keys.json` with the types, values, defaults and tiers from `interaction.md#config-keys`, each carrying a `setup` entry in a new `split` section.
- Add `split` to `SETUP_SECTIONS` in `shared/lib/config/KeyRegistry.js`, so the wizard accepts the section.
- **Ship the code fallbacks with the keys.** `KeyRegistryDefaults_spec` ("covers every registry key that has a default") fails for any key with a `default` but no code fallback, and the skill that uses the keys only lands in "Spec-first split flow: split flow question and Flow A/B issue sets". So this issue also adds a small Node config reader under `core/lib/utils/config/` (e.g. `SplitFlowConfig`). It reads both keys through the config chain and exports `DEFAULT_SPEC_FLOW = 'none'` and `DEFAULT_ASK_SPEC_FLOW = true`. `KeyRegistryDefaults_spec` gets a Node case for each key, and the later issue calls this reader instead of writing its own.
- Add the keys' Readers rows to `docs/agents/architecture/config-keys.md`, pointing at the new reader.
- Amend the Specs bullet everywhere it lives, keeping all copies byte-identical. That is `arcanum/migrations/repos/next/003.instructions.md` (edited in place) and the two `/init-claude` seeds that actually write it: `core/lib/commands/init-claude/InitClaudeSetupDocsStructure.js` (native) and `init-claude/scripts/setup_docs_structure_shell.sh` (shell). Also add a short note to `init-claude/setup_arcanum_split_issue.md`, the checklist-customisation dialogue: the checklist cannot opt out of the flow question, and opting out is `arcanum-split-issue.ask_spec_flow: false`.
- Correct `docs/agents/specs/spec-first-split-flow/migration.md`, which names `init-claude/setup_arcanum_split_issue.md` as "the matching `/init-claude` seed". That file holds no bullet; the seed is in the two files above.
- Add the `split` section to the setup-section lists in `cli/README.md` and `docs/agents/architecture/arcanum-cli/shortcuts.md` (and to the user guide's Setup wizard section, if it lists them).

**Out of scope:**
- The split's flow question itself, Flow A/B issue sets, and any skill or script change in `arcanum-split-issue/`. These belong to "split flow question and Flow A/B issue sets", which consumes the reader added here.
- A shell reader for the keys, unless that later issue needs one.
- Any migration that writes either key, any backfill, and any change to `docs/agents/specs.md` (the spec-contract and per-repo-migration issues).

### Design decisions

- **Keys and section:** two keys in a dedicated `split` setup section, as `interaction.md#config-keys` specifies. One combined enum (e.g. adding an `ask` value) was rejected by the spec, because `ask_spec_flow: false` must still carry a default flow. Reusing the `flow` section was rejected too: `flow` is next-step automation, not split behaviour.
- **Section order:** `SETUP_SECTIONS` becomes `identity, engine, git, flow, split, ci`. It sits next to the other skill-behaviour section, and `ci` stays last.
- **Reader:** a dedicated `SplitFlowConfig`. It cannot reuse `BooleanKeyConfig`, which hard-codes a `false` default and its own file layouts. It reads through the config chain's source-reporting read (value + tier), because the later issue must print "the applied flow and the tier it came from". It returns `{ specFlow, specFlowTier, askSpecFlow }`, with tier `default` when nothing is set.

### Edge cases

- **Invalid `spec_flow`** (a hand-edited file; `config set` and the wizard already reject it through the registry's enum check): warn on stderr and fall back to `none`, following `MergeBodyResolver`'s `git.merge_body_mode` precedent. The tier is reported as `default`.
- **Non-boolean `ask_spec_flow`:** warn and fall back to `true`, so the question is asked. That is the safe direction, never a silent flow choice.
- **`ask_spec_flow: false` with `spec_flow` unset:** applies `none` with tier `default`. This is the documented full opt-out without needing both keys.
- **Empty string:** neither key sets `allow_empty`, so `""` is invalid and treated like any other invalid value.
- **Tiers:** both keys allow `global, repo, local` with `default_tier: repo`. A `local` value wins as usual.

### Backward compatibility

- No behaviour change in this issue: nothing reads the keys yet except the new reader and its specs. Flow C (`none`) stays the default.
- `next/003` is unreleased: `2.4.0` is the latest tag and `repos/2.4.0/` has no Specs-bullet migration. So editing it in place is safe. Git-clone installs tracking `main` that already ran the old `next/003` keep the old bullet. The spec accepts this, since the checklist is guidance only.

### Migration

- No migration writes either key, and neither key goes into `.claude/configuration/arcanum-repo-config.json`.
- `next/003` and both seeds must land before the 2.5.0 bump. If they slip, the old text has shipped and must be replaced by a follow-up migration, not an edit (`migration.md#timing-constraint`).

### Testing strategy

- **shared:** `shared/spec/config/keys_spec.js` covers both entries (types, values, tiers, `setup` blocks) and `split` in `SETUP_SECTIONS`.
- **node:** a new `SplitFlowConfig_spec`:
  - with no config files: `none`, `default`, `true`;
  - each tier winning;
  - an invalid enum warns and falls back;
  - a non-boolean `ask_spec_flow` warns and falls back;
  - `ask: false` with `spec_flow` unset.

  `KeyRegistryDefaults_spec` gets Node cases comparing both registry defaults with `DEFAULT_SPEC_FLOW` / `DEFAULT_ASK_SPEC_FLOW`.
- **Seeds:** `core/spec/bin/migrationsSplitChecklistSpecs_spec.js` ("quotes the exact Specs bullet the native seed writes") keeps passing with the new text. `InitClaudeSetupDocsStructure_spec` and the shell seed's spec or parity check are updated to the new bullet.
- **client:** `cli/spec/lib/commands/config/setup_spec.js` covers the `split` section: the order, both prompts, an enum answer for `spec_flow`, and a y/n answer for `ask_spec_flow`.
- **Acceptance #8** (an unmigrated repo still gets the question): proven at this layer by the reader's no-config case resolving `askSpecFlow: true`, together with no migration writing either key. The end-to-end check (the skill actually asking) belongs to the "split flow question" issue.

### Agents

- **shared:** `keys.json`, `SETUP_SECTIONS`, `keys_spec`.
- **node:** `SplitFlowConfig` and its spec, `KeyRegistryDefaults_spec`, and the native seed `InitClaudeSetupDocsStructure.js` with its spec.
- **scripter:** the shell seed `init-claude/scripts/setup_docs_structure_shell.sh`.
- **client:** wizard tests, plus code if the generic per-setting flow needs it for the enum prompt (the `engine` enum suggests it does not), and `cli/README.md`.
- **skill-writer:** `next/003.instructions.md` (and `003.md` if its description quotes the bullet), and the `init-claude/setup_arcanum_split_issue.md` note.
- **architect:** `config-keys.md` Readers rows, the `migration.md` path correction, and `arcanum-cli/shortcuts.md`.

Not relevant: performance and security (config reads only), script-driven interaction (the wizard is the CLI's own prompter; no skill prompt changes here), and new root-level folders (none).

### Specs bullet (approved)

```markdown
- **Specs** — does any part of this work need a design agreed in `docs/agents/specs/` first, and do existing specs listed in `docs/agents/specs.md` constrain how the sub-issues are shaped? The split always asks which spec flow to use (specs first, specs inline, or none); use this item for guidance on when each fits. To skip the question, set `arcanum-split-issue.ask_spec_flow` to `false` (with `arcanum-split-issue.spec_flow` as the flow to apply).
```

## Benefits

- Repositories get the flow question by default with no migration, and can opt out deterministically through config instead of prose.
- The later "split flow question" issue consumes a tested reader instead of building its own, and the defaults drift spec stays green throughout.
