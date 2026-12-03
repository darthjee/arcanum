# Plan: Spec-first split flow: shared spec resolver

Issue: [961-spec-first-split-flow-shared-spec-resolver.md](../../issues/961-spec-first-split-flow-shared-spec-resolver.md)

## Overview
Build the shared, native-only spec resolver defined in [resolver.md](../../specs/spec-first-split-flow/resolver.md). It is a `core/lib/utils/spec-hub/SpecResolver.js` library, with git evidence, the fold-footer search and a Restore function. It is exposed through a new `spec-resolve` dispatch command and a native-only `arcanum/_lib/spec_resolve.sh` shim, for `auto-plan-issue` (#963). `spec_dialogue` (#962) uses the library in-process. The `node` agent owns the library, the command and every spec. The `scripter` agent owns the shim, the migration-status entry and the engine docs that list native-only commands.

## Agents involved

- [node](node.md)
- [scripter](scripter.md)

## Shared contracts

**Dispatch command** (registered in `core/lib/core/commands.js`):

```js
'spec-resolve': { module: 'commands/shared/SpecResolve.js', method: 'run', context: 'repo' }
```

- Args after the stripped `repoPath`: `<issue_id> [--json]`.
- Keep the default `RepoContext#validate()` guard: the target must be a repo path.

**Shim:** `arcanum/_lib/spec_resolve.sh <repo_path> <issue_id> [--json]`

```bash
engine_dispatch "$REPO_PATH" spec-resolve "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"
```

- With no `<repo_path>` or `<issue_id>`: usage on stderr, exit `1`.
- `<repo_path>` is forwarded as the first native argument (consumed by `context: 'repo'`), so `--prepend-repo-path` is not used.

**`arcanum/_lib/migration-status.json`:** `"spec-resolve": "native"`.

**Output (stdout), default `KEY=value` lines, in this order:**

```text
STATE=none|ready|not_ready
HUB=<hub path>                 # ready (and not_ready when the pointer parsed to a hub)
PART=<part path>               # ready: one per part, in hub order, deduplicated
REASON=missing|partial|invalid # not_ready only
SOURCE_LINE=<raw pointer line> # not_ready only
MISSING_PART=<path>            # not_ready missing/partial: one per missing path (the hub for missing)
MESSAGE=<one-line verdict>     # not_ready only
WARNING=<text>                 # one per warnings[] entry, any state
```

`MESSAGE=` always opens with ``the issue declares a spec at `<path>` and``, followed by one of:

- `it does not exist; spec generation has not run yet` — `history: none`.
- ``it was deleted in `<short sha>` `` — `history: deleted`.
- ``it was renamed to `<new hub path>` `` — `renamed_to` is set.
- ``content folded into `<file>`[, `<file>`...]`` — appended whenever footers match.
- `it does not exist; its history is unavailable` — `history: unknown`.
- `it is invalid: <reason>` — `invalid`.

**Output with `--json`:** one JSON object:

```json
{ "state": "...", "hub": "...|null", "parts": [], "missing_parts": [], "reason": "...|null",
  "source_line": "...|null", "warnings": [],
  "evidence": { "<missing path>": { "history": "none|deleted|unknown", "commit": "<sha>|null",
                "renamed_to": "<path>|null", "folded_into": [{ "file": "...", "issue": 946 }] } } }
```

**Exit codes:**

- `0`: any resolved state, `not_ready` included.
- `1`: `arcanum: <message>` on stderr, for a usage error, a failed GitHub fetch, or an unreadable hub or part.
