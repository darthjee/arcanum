# shared Plan: Add JSCPD duplication checking to shared/

Main plan: [plan.md](plan.md)

## Shared contracts

Produce `shared/.jscpd.json`, the `duplication` script (`jscpd --config .jscpd.json`) and the `jscpd` devDependency at `5.0.15`. `infra` calls `yarn duplication`.

## Implementation Steps

### Step 1 — Add the config, script and devDependency
Create `shared/.jscpd.json` with the same content as `core/.jscpd.json` (`path: ["lib"]`, `ignore: ["**/spec/**"]`, `reporters: ["console"]`, `threshold: 100`, `absolute: false`). Add the script and the exact-pinned devDependency to `shared/package.json`, and update `shared/yarn.lock` with Yarn. Do not add any runtime dependency. Do not change anything under `shared/lib/`, whatever the report says.

### Step 2 — Document it
Add the duplication report to the running instructions in `shared/README.md`, saying it is informational only.

## Files to Change
- `shared/.jscpd.json` — new config.
- `shared/package.json` — `duplication` script and `jscpd` devDependency.
- `shared/yarn.lock` — lock `jscpd` and its optional platform packages.
- `shared/README.md` — mention the report.

## CI Checks
- `shared`: `yarn lint && yarn test && yarn duplication` (CI jobs: `shared`, `shared-node-floor`)
