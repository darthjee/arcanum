# Plan: Split the oversized arcanum-split-issue command specs

Issue: [1081-split-the-oversized-arcanum-split-issue-command-specs.md](../../issues/1081-split-the-oversized-arcanum-split-issue-command-specs.md)

## Overview
Split five `arcanum-split-issue` command specs in `core/` into per-concern files under 300 lines, moving repeated setup into factories and reusing existing support. Test-only change.

See [node.md](node.md) for the full plan.
