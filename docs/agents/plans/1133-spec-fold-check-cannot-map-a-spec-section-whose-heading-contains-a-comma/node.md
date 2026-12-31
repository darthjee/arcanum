# Plan: spec_fold_check cannot map a spec section whose heading contains a comma

Issue: [1133-spec-fold-check-cannot-map-a-spec-section-whose-heading-contains-a-comma.md](../../issues/1133-spec-fold-check-cannot-map-a-spec-section-whose-heading-contains-a-comma.md)

## Overview
`SpecFoldMap` splits a row's section list on every comma, so headings with commas are never matched.

## Context
The issue allows either supporting such headings or forbidding them. Supporting them needs no change to the spec contract, so no template or migration changes.

## Implementation Steps

### Step 1 — Heading-aware matching (node)
In `core/lib/utils/spec-hub/SpecFoldMap.js`, when computing coverage gaps, read each row's comma-separated list against the known headings (the hub's for `hub:` rows, the part's for part-section rows): at each position the longest run of segments that equals a known heading (both compared as trimmed, non-empty segments joined by ", ") is taken as that one section; otherwise the single segment is a section name. Keep `parseLabel`'s validity rules. Add specs in `core/spec/lib/utils/spec-hub/SpecFoldMap_spec.js` for hub and part headings with commas, shared rows, and an unnamed comma heading still reported.

### Step 2 — Document the rule (architect)
State the matching rule in `docs/agents/architecture/spec-pipeline.md`, at the `complete-map` preflight check.

## Files to Change
- `core/lib/utils/spec-hub/SpecFoldMap.js` — heading-aware section matching
- `core/spec/lib/utils/spec-hub/SpecFoldMap_spec.js` — new cases
- `docs/agents/architecture/spec-pipeline.md` — matching rule

## CI Checks
- `core`: the Jasmine and lint runs of the `core` package, as configured in `.circleci/`

## Notes
- When headings overlap (for example `A`, `B` and `A, B` all exist), the longest match wins; an unmapped one is still reported, never silently accepted.
