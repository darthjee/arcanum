# Shared Plan: Spec-first split flow: split flow config keys and checklist wording

Main plan: [plan.md](plan.md)

## Shared contracts

Produces C1 (registry entries) and C2 (`SETUP_SECTIONS`) from [plan.md](plan.md#shared-contracts), exactly as written there. node (`KeyRegistryDefaults_spec`, `SplitFlowConfig`) and client (wizard) rely on both.

## Implementation Steps

### Step 1 — Register the keys and the `split` section

- Append the two C1 entries to `shared/lib/config/keys.json` after `next_step.clear.<skill>`.
- Insert `'split'` between `'flow'` and `'ci'` in `SETUP_SECTIONS` (`shared/lib/config/KeyRegistry.js:10`).
- `validateRegistry` already supports `enum` with `values`, `default_tier` and `setup` blocks. No validator change is expected; confirm the registry still validates.

### Step 2 — Specs

In `shared/spec/config/keys_spec.js`:
- add expectations that both entries exist with the C1 shape;
- update the "setup.section must be one of …" message to `identity, engine, git, flow, split, ci` (line ~284);
- keep the canonical-order sort check (line ~35) passing with the new section.

## Files to Change

- `shared/lib/config/keys.json` — two new entries (C1).
- `shared/lib/config/KeyRegistry.js` — `SETUP_SECTIONS` gains `split` (C2).
- `shared/spec/config/keys_spec.js` — new entries, the updated section list.

## CI Checks

- `shared`: `cd shared && yarn test && yarn lint` (CI jobs: `shared`, `shared-node-floor`)

## Notes

- Do not add either key to any repo-config seed: no tier file is written by this issue.
