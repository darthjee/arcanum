# Post-fold verification
New `core/lib/utils/spec-hub/SpecFoldVerify.js`, constructed with `{ repoPath }`. `async check(hubPath, foldIssue)` returns `{ check, detail }` failures from the **working tree**, with no network calls:

- **spec-files:** for a directory hub, the topic directory (`dirname(hubPath)`) must not exist; for a single-file hub, the file must not exist. Use `lstat`, so a leftover symlink counts. Detail: the leftover path.
- **index-row:** read `docs/agents/specs.md`; no table row (`|`-prefixed line outside fences) may contain the hub path, or the topic directory followed by `/` for a directory hub. A missing index file is treated as having no row. Detail: the row, trimmed.
- **footer:** `await SpecFoldFooter.find(repoPath, hubPath)` must contain at least one entry with `issue === Number(foldIssue)`. A footer with a different `#N` doesn't count. Detail: `no footer for <hubPath> by #N` (plus `found only #A, #B` when other footers exist).

## Files to Change
- `core/lib/utils/spec-hub/SpecFoldVerify.js` — new.
