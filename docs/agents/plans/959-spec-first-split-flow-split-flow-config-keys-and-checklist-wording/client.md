# Client Plan: Spec-first split flow: split flow config keys and checklist wording

Main plan: [plan.md](plan.md)

## Shared contracts

Relies on C1 and C2 ([plan.md](plan.md#shared-contracts)): the wizard is registry-driven (`setupItems` over entries carrying `setup`, in `SETUP_SECTIONS` order). Once shared lands, the `split` section and its two prompts appear with no wizard code change expected.

## Implementation Steps

### Step 1 — Wizard specs (and code only if needed)

In `cli/spec/lib/commands/config/setup_spec.js`:
- update every section list to `identity, engine, git, flow, split, ci` (lines ~89, ~98, ~102);
- add cases for the `split` section:
  - it runs between `flow` and `ci`;
  - "Default spec flow for splits" accepts `specs-first` and rejects an unknown value through the registry's enum validation;
  - "Ask the spec-flow question on split" accepts y/n;
  - the default tier offered is `repo`.

If the generic per-setting flow (`cli/lib/commands/config/setup/setting.js`) mishandles the enum prompt, fix it there. `engine.mode` is an existing enum prompt, so this is not expected. Also check whether the `split` section needs a configured repo, like the per-agent/CI sections. It should not, because both keys allow the `global` tier.

### Step 2 — CLI docs

Add `split` (the default spec flow and whether to ask the spec-flow question on `/arcanum-split-issue`) to the section lists in:
- `cli/README.md` (line ~223);
- `docs/guides/arcanum-cli.md` (line ~154);
- `docs/agents/architecture/arcanum-cli/shortcuts.md` (line ~64).

## Files to Change

- `cli/spec/lib/commands/config/setup_spec.js` — section lists, `split` cases.
- `cli/lib/commands/config/setup/setting.js` — only if the enum prompt needs a fix.
- `cli/README.md`, `docs/guides/arcanum-cli.md`, `docs/agents/architecture/arcanum-cli/shortcuts.md` — section lists.

## CI Checks

- `cli`: `cd cli && yarn test && yarn lint` (CI jobs: `cli`, `cli-node-floor`)
