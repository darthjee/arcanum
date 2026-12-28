# Issue: Split the oversized engine dispatch specs

## Description

Part of #1079. Seven engine dispatch spec files in `core/` are too big.

### Files

Paths are relative to `core/`. Owner: `node`.

| Lines | Path |
| --- | --- |
| 942 | `spec/bin/engineDispatchDocker_spec.js` |
| 446 | `spec/bin/sharedLibKeyRegistry_spec.js` |
| 440 | `spec/bin/sharedLibEngineDispatch_spec.js` |
| 330 | `spec/bin/monitorIssuesEngineDispatch_spec.js` |
| 326 | `spec/bin/autoFixAllGithubParity/engine_dispatch_spec.js` |
| 315 | `spec/bin/autoFixAllEngineDispatch_spec.js` |
| 304 | `spec/bin/initClaudeLabelsEngineDispatch_spec.js` |

## Problem

The files have 304 to 942 lines, which makes them hard to read and maintain, and they repeat setup and behavior.

## Expected Behavior

- Each resulting file is under 300 lines, including the support files this issue creates or grows.
- No production code changes.
- The same test cases still run and pass, with no drop in coverage.

## Solution

- Split them into smaller files.
- Extract common code into factories.
- Extract common behavior into support.

### Scope

- In: the seven files above, the new support files they need, and references to the old file names (`docs/agents/architecture/docker-engine.md`, "Dispatch-level specs", and the header comment of `spec/support/factories/engineDispatchDockerSetup.js`).
- Out: production code, other `*EngineDispatch` specs, and reorganising support files that are already over 300 lines (`engineDispatchDockerSetup.js`, `dockerParity.js`, `shellConfigKeys.js`).

### Layout

- Each original file becomes a directory named after it, holding one `<concern>_spec.js` per group of top-level `describe` blocks, as in `spec/bin/autoFixAllGithubParity/`. For example `spec/bin/engineDispatchDocker/docker_run_argv_spec.js`.
- `autoFixAllGithubParity/engine_dispatch_spec.js` is split into sibling files in its directory, named `engine_dispatch_<concern>_spec.js`.
- Setup used by one original file goes in a new factory under `spec/support/factories/`; behavior asserted by more than one spec goes in `spec/support/sharedExamples/`.
- Existing shared examples and factories are reused before new ones are written.
- Oversized existing support files do not grow: new helpers go in new files.

Alternative rejected: flat sibling files with a common prefix, which would add many more entries to the already large `spec/bin/`.

### Edge cases

- Specs run in random order, so each new file sets up and tears down its own fixtures and shares no mutable state at module level.
- `describe` titles repeat across the new files where needed, so that full spec names do not change.
- New files keep the `_spec.js` suffix, so that `spec/support/jasmine.json` still picks them up.
- `spec/docker/dispatchFixtureCrash_spec.js` and other specs import from `engineDispatchDockerSetup.js`; its existing exports stay.

### Testing

- Compare the sorted list of full spec names before and after: it must be identical.
- `yarn test` and `yarn lint` pass in `core/`, and the c8 coverage summary does not drop.

### Compatibility, performance, security and migration

- Test-only change: no behavior, config or data shape changes, so no migration.
- No new root folder, and nothing new prompts the user.
- Fakes (`docker`, `gh`, `ssh`) keep being used, so no spec gains network or daemon access.

## Benefits

Smaller specs with shared factories and support are easier to read, review and extend.
