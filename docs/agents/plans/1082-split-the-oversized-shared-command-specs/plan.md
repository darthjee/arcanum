# Plan: Split the oversized shared command specs

Issue: [1082-split-the-oversized-shared-command-specs.md](../../issues/1082-split-the-oversized-shared-command-specs.md)

## Overview

Split five oversized specs in `core/` into per-file spec directories, moving setup into factories under `core/spec/support/`. Test-only change: the same spec names run and no production code changes.

See [node.md](node.md) for the full plan.
