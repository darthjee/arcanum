# Plan: Spec-first split flow: split flow config keys and checklist wording

Issue: [959-spec-first-split-flow-split-flow-config-keys-and-checklist-wording.md](../../issues/959-spec-first-split-flow-split-flow-config-keys-and-checklist-wording.md)

## Overview

Register `arcanum-split-issue.spec_flow` and `arcanum-split-issue.ask_spec_flow` in the config registry under a new `split` setup section. Ship a Node reader, `SplitFlowConfig`, whose exported defaults keep `KeyRegistryDefaults_spec` green before the split skill reads the keys. Rewrite the split checklist's Specs bullet, byte-identical, in the unreleased `next/003` migration and both `/init-claude` seeds. All of this must land before the 2.5.0 bump. No migration writes either key.

## Agents involved

- [shared](shared.md) — registry entries and `SETUP_SECTIONS` (land first: the others depend on them).
- [node](node.md) — `SplitFlowConfig`, defaults drift cases, native seed bullet, `config-keys.md` Readers rows.
- [scripter](scripter.md) — shell seed bullet.
- [client](client.md) — setup wizard `split` section specs and CLI docs.
- [skill-writer](skill-writer.md) — `next/003` wording, the `/init-claude` checklist note, the `migration.md` correction.

## Shared contracts

### C1 — Registry entries (`shared/lib/config/keys.json`)

Appended after the `next_step.clear.<skill>` entry:

```json
{
  "key": "arcanum-split-issue.spec_flow",
  "type": "enum",
  "values": ["specs-first", "specs-inline", "none"],
  "tiers": ["global", "repo", "local"],
  "default_tier": "repo",
  "default": "none",
  "description": "Spec flow the split's flow question pre-selects (specs-first = Flow A, specs-inline = Flow B, none = Flow C)",
  "setup": {"section": "split", "order": 1, "prompt": "Default spec flow for splits"}
},
{
  "key": "arcanum-split-issue.ask_spec_flow",
  "type": "boolean",
  "tiers": ["global", "repo", "local"],
  "default_tier": "repo",
  "default": true,
  "description": "Ask the split's spec-flow question; false applies spec_flow silently",
  "setup": {"section": "split", "order": 2, "prompt": "Ask the spec-flow question on split"}
}
```

### C2 — Setup sections

`SETUP_SECTIONS` in `shared/lib/config/KeyRegistry.js` becomes `['identity', 'engine', 'git', 'flow', 'split', 'ci']`. Every message that lists the sections reads `identity, engine, git, flow, split, ci`.

### C3 — `SplitFlowConfig` (`core/lib/utils/config/SplitFlowConfig.js`)

- Named exports:
  - `DEFAULT_SPEC_FLOW = 'none'`
  - `DEFAULT_ASK_SPEC_FLOW = true`
  - `SPEC_FLOWS = Object.freeze(['specs-first', 'specs-inline', 'none'])`
- Default export: class `SplitFlowConfig`, `constructor({ configChain = new ConfigChain(), stderr = process.stderr } = {})`.
- `async resolve(repoPath)` returns `{ specFlow, specFlowTier, askSpecFlow }`:
  - `specFlow`: one of `SPEC_FLOWS`.
  - `specFlowTier`: `local`, `repo`, `global`, or `default` when `spec_flow` is unset or invalid.
  - `askSpecFlow`: a boolean.
- Reads use `ConfigChain#readWithSource(repoPath, 'arcanum-split-issue', '<key>')`.
- An invalid `spec_flow` warns on stderr: `Warning: unrecognized arcanum-split-issue.spec_flow value '<v>' — falling back to 'none'.`
- A non-boolean `ask_spec_flow` warns: `Warning: unrecognized arcanum-split-issue.ask_spec_flow value '<v>' — falling back to 'true'.`

### C4 — The Specs bullet (byte-identical in all three places)

```markdown
- **Specs** — does any part of this work need a design agreed in `docs/agents/specs/` first, and do existing specs listed in `docs/agents/specs.md` constrain how the sub-issues are shaped? The split always asks which spec flow to use (specs first, specs inline, or none); use this item for guidance on when each fits. To skip the question, set `arcanum-split-issue.ask_spec_flow` to `false` (with `arcanum-split-issue.spec_flow` as the flow to apply).
```

Lives in:
- `arcanum/migrations/repos/next/003.instructions.md` (skill-writer)
- `core/lib/commands/init-claude/InitClaudeSetupDocsStructure.js` (node)
- `init-claude/scripts/setup_docs_structure_shell.sh` (scripter; backticks escaped as in the current line)

`core/spec/bin/migrationsSplitChecklistSpecs_spec.js` and `core/spec/bin/initClaudeSetupDocsStructureParity_spec.js` only pass once all three match.
