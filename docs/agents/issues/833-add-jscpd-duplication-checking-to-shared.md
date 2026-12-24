## Description

Add JSCPD duplication checking to `shared/`, like `core/` has today. It was deliberately left out of #822 (scaffold `shared/`) to keep that issue to the spec's tooling list (Jasmine, c8, ESLint).

## Problem

`shared/` (epic #816) is meant to grow as new code consumed by both `core/` and `cli/` lands there, but it has no duplication check. `core/` runs JSCPD (`core/.jscpd.json`, `yarn duplication`), informational only (`yarn duplication || true` in CircleCI).

## Expected Behavior

- `shared/.jscpd.json` (scanning `lib`, ignoring `spec/`) and a `duplication` script in `shared/package.json`, with `jscpd` as a devDependency.
- A `shared-duplication` Makefile target and a CircleCI step in the `shared` job, non-blocking like core's.
- `shared/.jscpd.json` added to `scripts/build_release_zip.sh` `EXCLUDES` and the root `.dockerignore`, like `core/.jscpd.json` (#817), with the packaging spec updated.

## Solution

- `shared`: the config file, the script and the devDependency (`yarn.lock` updated).
- `infra`: the Makefile target, the CircleCI step, and the `EXCLUDES`/`.dockerignore` entries plus the packaging spec case.

## Dependencies

After #822 (scaffold `shared/`) and #823 (its dev container and CI job). Best done after #817, which sets the dev-only exclude pattern.

## Scope

In scope: a tool that analyses duplication in `shared/lib/` and reports it.

Out of scope:

- Fixing or refactoring any duplication the tool finds. This issue only provides the report.
- Making the check a CI gate.
- Duplication checking for `cli/`, or across packages (`core/`, `cli/` and `shared/` together).

## Details

- `shared/.jscpd.json` mirrors `core/.jscpd.json` (`path: ["lib"]`, `ignore: ["**/spec/**"]`, console reporter, `threshold: 100`, `absolute: false`), so findings never fail the command.
- `jscpd` is pinned to `5.0.15` (the version `core/` locks), following the exact pins of `shared/`'s other devDependencies. It needs Node `>=18`, so the `shared-node-floor` job (Node 22.13.0) can still install it.
- `shared/` keeps zero runtime dependencies: `jscpd` is a devDependency only.
- The Makefile target is `shared-duplication`, run in the `shared` compose service. It is not added to `shared-check`.
- The CircleCI step is `yarn duplication || true`, in the `shared` job only.
- Docs updated with the change: `shared/README.md`, `docs/agents/architecture/shared-lib.md` (tooling and Makefile lists), the `EXCLUDES` list in `docs/agents/architecture/install-and-release.md`, and the scope list in `.claude/agents/shared.md`.

## Testing

- `make shared-duplication` runs, prints a report and exits 0.
- The packaging spec (`core/spec/release/buildReleaseZipList_spec.js`) asserts `shared/.jscpd.json` is not in the release zip.
- `shared-check` still passes.

## Compatibility

No runtime behaviour changes, nothing new ships to installs, and no per-repo migration is needed.

## Autonomous decisions

- **Findings:** report only, fix nothing (stated by the owner).
- **Config layout:** a per-package config rather than one root config, as stated in the issue and matching `core/`.
- **Version pin:** exact `5.0.15`, matching `shared/`'s pinning convention.
- **`shared-check`:** unchanged, since the report is informational (smallest scope; assumption).
- **Dependencies:** #822, #823 and #817 are closed, so nothing blocks this.
