# Git evidence
Add `SpecGitEvidence`, built as `new SpecGitEvidence({ repoPath, execFileAsync })`, with `async for(path, { isHub })` → `{ history, commit, renamed_to }`. It follows [resolver.md#git-evidence-for-missing](../../../specs/spec-first-split-flow/resolver.md#git-evidence-for-missing) and the issue's "Git evidence" decisions:

1. The result is `history: 'unknown'` (with no commit) when:
   - `git -C <repo> rev-parse --is-inside-work-tree` fails, or git is not found (`ENOENT`);
   - `git rev-parse --is-shallow-repository` prints `true`;
   - `git cat-file -e HEAD:<path>` succeeds (the path is still in `HEAD`, so this is an uncommitted deletion);
   - any later git call fails.
2. Otherwise run `git log -M --name-status --format=%x00%H -- docs/agents/specs/` once per resolve (memoise within one `resolve()` call only; there is no cross-call cache), and walk the commits newest first.
   - The first `D\t<path>` or `R<score>\t<path>\t<new>` row whose old path equals `path` decides.
   - `R` on the hub gives `history: 'deleted'`, `commit`, and `renamed_to: <new>`. Report `renamed_to` only when `<new>` has a hub shape (a `specs.md` inside a topic directory, or `<topic>.md` directly under `docs/agents/specs/`); otherwise treat the row as a deletion.
   - `R` on a part, or any `D`, gives `history: 'deleted'` with `commit`.
   - No row means `history: 'none'`.

Wire it into `SpecResolver`: for a missing path, also call `SpecFoldFooter.find` on the hub path, and put `{ history, commit, renamed_to, folded_into }` into `evidence[path]`.

## Files to Change
- `core/lib/utils/spec-hub/SpecGitEvidence.js` — new class.
- `core/lib/utils/spec-hub/SpecResolver.js` — call the evidence and footer helpers for missing paths.
- `core/spec/lib/utils/spec-hub/SpecGitEvidence_spec.js` — specs using real temporary git repos (`git init`, commits with a fixed author through `-c user.name/-c user.email`):
  - never existed gives `none`; `git rm` gives `deleted` with the sha;
  - a `git mv` of the hub, and of the topic directory, gives `renamed_to`;
  - a renamed part is a deletion;
  - `git clone --depth 1 file://…` gives `unknown`; a non-git directory gives `unknown`; an injected `ENOENT` gives `unknown`;
  - an uncommitted deletion gives `unknown`;
  - a spec that only exists in the working tree is `ready` (resolver-level spec).
- `core/spec/lib/utils/spec-hub/SpecResolver_spec.js` — add:
  - testing.md Fold row 79: a hub deleted after a fold, with a footer present, gives `missing` with the deletion commit and `folded_into`;
  - `partial` with per-part evidence.
