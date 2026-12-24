# Plan: auto-fix-issue's spec preflight has no recovery path for Spec Generation issues (self-referential pointer)

Issue: [1020_auto-fix-issue-s-spec-preflight-has-no-recovery-path-for-spec-generation-issues-self-referential-pointer.md](../../issues/1020-auto-fix-issue-s-spec-preflight-has-no-recovery-path-for-spec-generation-issues-self-referential-pointer.md)

## Overview

Exempt a `Spec Generation`-labelled issue from `SpecPreflight`'s verdict row 1 when its own declared hub has never existed (`reason: missing`, git evidence `history: none`), so a spec-generation issue's fix step can create its own hub instead of being structurally blocked forever. Every other `not_ready` reason, every other git-evidence state, and every non-generation issue keep today's fail-closed behavior unchanged.

See [node.md](node.md) for the full plan.
