# Preflight checks
New `core/lib/utils/spec-hub/SpecFoldPreflight.js`, constructed with `{ repoPath, repoConfig, issueClient, execFileAsync }` (injectable for specs). `async check(hubPath, foldIssue)` returns an array of `{ check, detail }` failures (empty = pass), running every check (no short-circuit).

**Source of truth: the base ref.** `ref = await repoConfig.getSafeBranch()` (default `origin/main`). Read the hub with `git show <ref>:<hubPath>`. For a directory hub (`…/<topic>/specs.md`), list the topic directory with `git ls-tree -r <ref> -- <topicDir>/` (the mode column identifies symlinks, `120000`), and read each listed part with `git show`. An unreadable hub or ref throws (operational error), it is not a refusal.

Checks, in this order:
- **open-pointers:** `issueClient.listOpenIssues()`; for each body, `SpecHubPointer` gives the hub path (first match, the same way the resolver reads it). Match on equality with `hubPath`; exclude `foldIssue`, issues labelled `Epic` (via `LabelConfig`'s name for Epic if it exposes one, otherwise the literal `Epic`), and pull requests. Detail: `#N <title>` per issue (titles cleaned with `SpecDialogueMenu.clean`), joined with `, `.
- **complete-map:** `SpecFoldMap.gaps(...)` over the hub and its listed parts. Detail: the unmapped entries joined with `, `. A single-file hub has no parts, so only `hub:` units count.
- **listed-files:** directory hubs only. Every `ls-tree` entry other than `specs.md` must be a listed part; a symlink is always reported as unlisted. A listed part absent from the base ref is reported too (`missing: <part>`).
- **destinations:** every path from `SpecFoldMap.destinationPaths` across non-`drop` rows, checked with `SpecFoldMap.destinationProblem`. Detail: `<path> (<reason>)`.
- **status:** `SpecHubMetadata.parse(text).status` must be exactly `Implementing`. Detail: `Status is <value or missing>; only Implementing can be folded`.
- **fold-issue:** `SpecHubMetadata.foldIssueNumber(foldedBy)` must equal `foldIssue`. Detail: `Folded by is missing` or `Folded by names #M, not #N`.

## Files to Change
- `core/lib/utils/spec-hub/SpecFoldPreflight.js` — new.
