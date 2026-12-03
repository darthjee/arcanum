# Fold-footer helper
Add a small shared helper that finds fold provenance footers, as [fold.md#provenance-footer](../../../specs/spec-first-split-flow/fold.md#provenance-footer) defines them: ``> Folded from spec `<hub path>` by #<N>.``. The resolver uses it now, and `spec_fold_check --verify` (#968) will reuse it.

- `SpecFoldFooter.line(hubPath, issue)` builds the exact footer line.
- `SpecFoldFooter.find(repoPath, hubPath)` walks `docs/agents/**/*.md` on the working tree.
  - It does not follow symlinked files or directories (`lstat`).
  - It matches lines equal to the footer for that exact hub path, with any `#N`.
  - It returns every match as `{ file, issue }`, with `file` relative to `repoPath`, sorted by file and then line.
  - A missing `docs/agents` gives `[]`.

## Files to Change
- `core/lib/utils/spec-hub/SpecFoldFooter.js` — new helper.
- `core/spec/lib/utils/spec-hub/SpecFoldFooter_spec.js` — specs:
  - exact match only, so a different hub path or a prefix path does not match;
  - several matches, including the same hub path with different `#N` (row 73 of testing.md's Fold table: every match is reported);
  - a symlinked doc is skipped;
  - no `docs/agents` gives `[]`.
