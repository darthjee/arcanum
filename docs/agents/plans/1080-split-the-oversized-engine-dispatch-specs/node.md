# Node Plan: Split the oversized engine dispatch specs

Main plan: [plan.md](plan.md)

## Overview
Each original `spec/bin/<name>_spec.js` becomes a directory `spec/bin/<name>/` of `<concern>_spec.js` files. Paths below are relative to `core/` unless they start with `docs/`.

## Context
Part of #1079. Full spec names must not change, and no production code changes. Specs run in random order (`spec/support/jasmine.json`).

## Steps

- [01 — Record the baseline](node/01-record-baseline.md)
- [02 — Split the docker dispatch spec](node/02-split-docker-spec.md)
- [03 — Split the shared lib specs](node/03-split-shared-lib-specs.md)
- [04 — Split the shim routing specs](node/04-split-shim-routing-specs.md)
- [05 — Update references and verify](node/05-update-references-and-verify.md)

## CI Checks
- `core`: `yarn test` (CI job: `test`)
- `core`: `yarn lint` (CI job: `checks`)

## Notes
- Do not grow `spec/support/factories/engineDispatchDockerSetup.js` (544 lines); many specs import it, so keep its exports. New helpers go in new files.
- Imports from a new subdirectory need one more `../`; check `import.meta`-relative and fixture paths too.
- The line ranges in the steps refer to the files before the split.
