# Plan: Add JSCPD duplication checking to shared/

Issue: [833-add-jscpd-duplication-checking-to-shared.md](../../issues/833-add-jscpd-duplication-checking-to-shared.md)

## Overview
Give `shared/` the same informational duplication report `core/` has: a JSCPD config, a `yarn duplication` script, a Makefile target and a non-blocking CircleCI step, with the config kept out of the release zip and runtime image. The tool only analyses: no duplication it reports is fixed in this issue.

## Agents involved

- [shared](shared.md)
- [infra](infra.md)
- [architect](architect.md)

## Shared contracts

- Config file: `shared/.jscpd.json`.
- Package script in `shared/package.json`: `"duplication": "jscpd --config .jscpd.json"`.
- devDependency: `jscpd` pinned to `5.0.15`.
- Makefile target: `shared-duplication` (not part of `shared-check`).
- CircleCI step in the `shared` job: `yarn duplication || true`.

`shared` delivers the first three; `infra` and `architect` rely on them by these exact names.
