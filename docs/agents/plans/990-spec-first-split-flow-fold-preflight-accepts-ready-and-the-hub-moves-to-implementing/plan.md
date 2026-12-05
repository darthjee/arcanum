# Plan: Spec-first split flow: fold preflight accepts Ready, and the hub moves to Implementing

Issue: [990-spec-first-split-flow-fold-preflight-accepts-ready-and-the-hub-moves-to-implementing.md](../../issues/990-spec-first-split-flow-fold-preflight-accepts-ready-and-the-hub-moves-to-implementing.md)

## Overview
Make `spec_fold_check`'s status check match the spec contract (`Ready` and `Implementing` pass, everything else fails), and advance the spec-first split flow hub to `Implementing` so #946 can fold it.

See [node.md](node.md) for the full plan.
