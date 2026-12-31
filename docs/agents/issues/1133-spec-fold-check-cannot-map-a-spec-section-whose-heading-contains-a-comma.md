# spec_fold_check cannot map a spec section whose heading contains a comma

## Context

`SpecFoldMap` (`core/lib/utils/spec-hub/SpecFoldMap.js`) reads the section names of a `## Fold map` row with `list.split(',')`. A `##` heading that contains a comma, such as `Access, credentials, rate limits and logging`, can therefore never be mapped: `spec_fold_check` fails with `complete-map` ("has no fold map row") although the row exists.

## What needs to be done

Make headings containing commas mappable, without changing the fold map row syntax:

- When checking coverage, read a row's comma-separated section list against the real `##` headings of the hub (for `hub:` rows) or of the part (for `` `part.md`: `` rows): at each position, the longest run of comma-separated segments that equals a known heading is taken as that one section; otherwise the single segment is taken as a section name.
- Existing rows without commas in headings keep behaving as they do today.
- Add specs for the new matching.
- Document the matching rule in `docs/agents/architecture/spec-pipeline.md` (the `complete-map` check).

## Acceptance criteria

- [ ] A hub section whose heading contains a comma is covered by a `hub:` row that names it
- [ ] A part section whose heading contains a comma is covered by a `` `part.md`: `` row that names it
- [ ] Such a heading can share a row with other sections
- [ ] A heading with a comma that no row names is still reported by `complete-map`
- [ ] Rows whose headings have no commas are matched as before
- [ ] The matching rule is documented
