# Resolver core: states, confinement, symlinks
Create `SpecResolver` with `new SpecResolver({ repoPath, gitEvidence, foldFooter })` and `async resolve(body)`. It returns the stable shape from [resolver.md#output-shape](../../../specs/spec-first-split-flow/resolver.md#output-shape): `{ state, hub, parts, missing_parts, reason, source_line, warnings, evidence }`.

Flow:
1. `SpecHubPointer.parse(body)`.
   - `match === null`: `state: 'none'`, with no filesystem or git access.
   - Every `extra` line, and a non-canonical position, adds a `warnings[]` entry.
   - `match.valid === false`: `not_ready` / `invalid`, and nothing is read.
2. `lstat` the topic directory (directory layout) and then the hub.
   - Any symlink is `invalid`, with no realpath exception.
   - A hub that is not a regular file is `invalid`.
   - An absent hub is `missing`: `missing_parts: [hub]`, with evidence from step 03.
3. Read the hub and take only the links under its `## Parts` heading (up to the next H2). Links elsewhere are ignored, and a hub with no `## Parts` has `parts: []`.
   - Resolve each link relative to the hub's directory.
   - A part is `invalid` when it: is an absolute target, contains `..`, escapes `docs/agents/specs/<topic>/`, belongs to a single-file hub, carries a `#fragment` or `?query`, is not a `.md` file, is a directory, or is a symlink.
   - Duplicates are dropped silently, keeping the first.
4. When every part exists, the result is `ready`. Otherwise it is `not_ready` / `partial`, with `missing_parts` and evidence for each missing part.
5. A hub or part that exists but cannot be read (for example `EACCES`) throws; it is not a state.

Existence is always checked on the working tree.

## Files to Change
- `core/lib/utils/spec-hub/SpecResolver.js` — new class.
- `core/spec/lib/utils/spec-hub/SpecResolver_spec.js` — specs covering:
  - every row of testing.md's Resolver table that is not git-related: escaping part, text/target mismatch, a second pointer adds a warning, a fenced pointer is ignored, symlinks (hub, part, topic directory), links outside `## Parts`, a single-file hub, a directory or non-`.md` part, a duplicate part, a non-canonical pointer, trailing text;
  - the issue's extra edge cases: fragment/query, a directory hub with no `## Parts`, a hub that is a directory, an unreadable file throws, and no pointer means no filesystem access.

  Use temporary directories, through `core/spec/support/utils/tempDir.js`.
