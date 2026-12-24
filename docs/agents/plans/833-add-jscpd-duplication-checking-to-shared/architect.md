# architect Plan: Add JSCPD duplication checking to shared/

Main plan: [plan.md](plan.md)

## Shared contracts

Document `shared/.jscpd.json`, `yarn duplication`, `jscpd` and `make shared-duplication` by these names.

## Implementation Steps

### Step 1 — Update the docs
In `docs/agents/architecture/shared-lib.md` (Tooling and CI), add `jscpd` to the devDependencies, `shared-duplication` to the Makefile targets and the non-blocking report to the `shared` job. Add `shared/.jscpd.json` to the dev-only `EXCLUDES` list in `docs/agents/architecture/install-and-release.md`, and to the files in scope in `.claude/agents/shared.md`.

## Files to Change
- `docs/agents/architecture/shared-lib.md` — tooling, Makefile and CI lists.
- `docs/agents/architecture/install-and-release.md` — `EXCLUDES` list.
- `.claude/agents/shared.md` — scope list.
