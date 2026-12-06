# spec-drift command

Add `core/lib/commands/shared/SpecDrift.js`, modelled on `SpecResolve.js`: constructor `(repoContext, { resolver = new SpecResolver({ repoPath }) } = {})`, plus `async run(...args)` returning stdout as a string.

- **Argument parsing:** `('--stamp', hub)` selects stamp mode. A single non-flag argument selects check mode. Anything else throws `Usage: spec-drift <repo_path> (<plan_dir> | --stamp <hub_path>)`.
- **Hub resolution (shared helper):** throw `the hub path "<p>" is not allowed` unless `SpecHubPointer.isHubPath(p)`. Otherwise call `resolver.explain(SpecHubPointer.format(p))`. An `invalid` result throws with `invalidDetail`. A `ready` result gives `[hub, ...parts]` to `SpecRevision.compute`. `not_ready` with reason `missing` or `partial` maps to "missing".
- **Stamp mode:** print `REVISION=<rev>` for a ready hub. Throw `the spec at <hub> is not ready (<reason>)` otherwise.
- **Check mode:** resolve `<plan_dir>` against `repoContext.repoPath` when it is relative. Throw if `plan.md` does not exist. Find the `Spec:` and `Spec revision:` lines with the regexes and file order in the shared contracts. Compute the state with the precedence `no_spec`, `missing`, `unstamped`, `changed`, `none`. Print the four keys in order, with empty values where unknown, newlines stripped from values like `SpecResolve` does.

Register `'spec-drift': { module: 'commands/shared/SpecDrift.js', method: 'run', context: 'repo' }` in `core/lib/core/commands.js` (keep the table sorted) and add `spec-drift` to the `'repo'` list in the JSDoc comment at the top of the file.

Specs in `core/spec/lib/commands/shared/SpecDrift_spec.js`, with a temp repo holding a directory hub with two parts and a plan directory:
- `no_spec` (a plan without a `Spec:` line)
- `unstamped` (with `CURRENT_REVISION` filled)
- `none`, and `changed` after editing a part
- `missing` with the hub deleted, and `missing` with one part deleted (partial)
- Case A2: the `Spec:` line lives in `<agent>.md`, not `plan.md`
- stamp mode on a ready hub, and an error on a missing hub
- errors: a usage error, a hub path outside the allowlist (e.g. `docs/agents/specs/../x.md`), and no `plan.md`
- the stamp printed by stamp mode equals `CURRENT_REVISION` from check mode for the same hub

## Files to Change
- `core/lib/commands/shared/SpecDrift.js`: new.
- `core/lib/core/commands.js`: registry entry and JSDoc list.
- `core/spec/lib/commands/shared/SpecDrift_spec.js`: new.
