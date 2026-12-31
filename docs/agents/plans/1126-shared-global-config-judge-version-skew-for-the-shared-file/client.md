# Client Plan: Shared global config: judge version skew for the shared file

Main plan: [plan.md](plan.md)

## Context
Already done (#1125): `sharedSkew` / `mayBeOlderInstall` in `cli/lib/skew.js`, `shared` versions embedded apart by `cli/scripts/build.mjs`, exit `5` unless `--force`, read warnings, `info`, `doctor`, the note on `set`, and the seed entry.

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Steps

- [01 — Older-install note on unset](client/01-unset-older-install-note.md)
- [02 — Cover skew and the note with specs](client/02-skew-specs.md)
- [03 — Document older CLI behaviour](client/03-user-guides.md)

## CI Checks
- `cli`: `yarn lint`, `yarn test`, `yarn build` (CI jobs: `cli`, `cli-node-floor`)

## Notes
- Shortcuts and `setup` take no `--force`; this stays as is.
- The note cannot fire in a built CLI until the release bump moves the seed entry out of `repos/next/`. This is expected.
