# Plan: Auto-fix-all autonomous pipeline: write the spec (generation)

Issue: [1015-auto-fix-all-autonomous-pipeline-write-the-spec-generation.md](../../issues/1015-auto-fix-all-autonomous-pipeline-write-the-spec-generation.md)

## Overview

This issue is the generation sub-issue of the Flow A split of #1014. It creates the spec hub and its two parts, with structure only — no design content, which is left to the two enhancement sub-issues (#1016, #1017).

## Context

Parent issue #1014 overhauls `auto-fix-all` into a fully autonomous enhance → discuss → plan → implement pipeline across a queue of issue ids. The hub this issue creates is the pipeline-spec hub for that work.

## Steps

- [01 — Create the spec hub](plan/01-create-the-spec-hub.md)
- [02 — Create the two spec parts](plan/02-create-the-two-spec-parts.md)
- [03 — Add the hub to the specs index](plan/03-add-the-hub-to-the-specs-index.md)

## Notes

- planned without the declared spec at `docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md` by user choice in discuss-issue
- This issue decides structure only; the actual design content (which topics get auto-resolved, blocker-flagging mechanism, etc.) is written by the two enhancement sub-issues, not here.
