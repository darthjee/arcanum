# Plan: Spec-first split flow: canonical spec-hub pointer and shared parser

Issue: [958-spec-first-split-flow-canonical-spec-hub-pointer-and-shared-parser.md](../../issues/958-spec-first-split-flow-canonical-spec-hub-pointer-and-shared-parser.md)

## Overview
Add `core/lib/utils/spec-hub/SpecHubPointer.js`, the single shared parser for the `**Spec hub:**` pointer. It has no I/O and exposes `parse`, `format` and `insert`, with unit specs for every rule in `pointer.md`. The plan also adds a one-line kebab-case `<topic>` rule to `pointer.md`. All of the work belongs to `node`.

See [node.md](node.md) for the full plan.
