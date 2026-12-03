# Restore
Add `async restore(commit)` to `SpecResolver`, or as a sibling `SpecRestore` class sharing the same `repoPath` and `execFileAsync`. It follows [resolver.md#restore-semantics](../../../specs/spec-first-split-flow/resolver.md#restore-semantics), but the target paths are an argument rather than something it derives:

- `restore({ hub, paths, commit })`:
  - lists the spec files at `<commit>^` with `git ls-tree -r --name-only <commit>^ -- <topic dir or hub>`;
  - keeps only the paths that are absent from the working tree (`lstat` gives `ENOENT`);
  - writes each one with `git show <commit>^:<path>`, creating parent directories;
  - never overwrites, and never touches the index or commits;
  - returns the sorted list of restored paths.
- It refuses (throws) when:
  - `commit` is not a full or short hex sha;
  - a listed path falls outside the spec's own root;
  - `history` is `unknown`, which means the caller passed no commit.

The `--restore` CLI flag and the `RESTORED=` lines are #962's, so this step adds no CLI surface.

## Files to Change
- `core/lib/utils/spec-hub/SpecResolver.js` (or a new `SpecRestore.js`) — the restore function.
- `core/spec/lib/utils/spec-hub/SpecRestore_spec.js` (or extend `SpecResolver_spec.js`) — specs in real temporary git repos:
  - restore a deleted directory hub with all its parts;
  - restore a single-file hub;
  - with some paths already present (including a locally edited hub), only the absent paths are written and the existing contents are unchanged;
  - nothing is staged;
  - an invalid commit is refused.
