# Issue: Spec-first split flow: shared spec resolver

**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)
**Implements:** [resolver.md](docs/agents/specs/spec-first-split-flow/resolver.md) · tests: [testing.md#resolver](docs/agents/specs/spec-first-split-flow/testing.md#resolver) · acceptance: [acceptance.md](docs/agents/specs/spec-first-split-flow/acceptance.md#acceptance-criteria) #4, #5

## Description
Part of #945, the implementation split of the spec-first split flow (epic #938). The linked spec sections are the source of truth: the spec wins on technical detail, this issue on scope.

The shared, native-only resolver: the safety criterion, the states, part-path confinement, the symlink rules, the output shape, git evidence for `missing` (including `renamed_to`), and the restore semantics. It includes the non-interactive CLI path that `auto-plan-issue` uses.

Likely agents: node.

### Dependencies
- **Blocked by:** Spec-first split flow: spec contract in docs/agents/specs.md; Spec-first split flow: canonical spec-hub pointer and shared parser.
- **Blocks:** Spec-first split flow: shared spec dialogue (spec_dialogue); Spec-first split flow: spec consumption in discuss-issue, plan-issue and auto-plan-issue; Spec-first split flow: split reentrancy (spec-driven implementation split); #946 (fold).
- The "blocked by" links are created by #945 after the push.

## Problem
`discuss-issue`, `plan-issue`, `auto-plan-issue`, the shared `spec_dialogue` (#962) and the spec-driven split (#967) all need to decide, from an issue's `**Spec hub:**` pointer, whether the spec can be read. Today only the pure-string pointer parser exists (`core/lib/utils/spec-hub/SpecHubPointer.js`, #958). Nothing checks the hub and parts on disk, enforces confinement and symlink rules, or reads git to tell a never-generated spec from a deleted, renamed or folded one. Without one shared resolver, each consumer would re-implement these safety rules and drift.

## Expected Behavior
### Acceptance criteria
- (spec #4) An issue whose pointer file is absent, and whose path has no deletion history, produces the "generation has not run" verdict and blocks automation with an explicit reason.
- (spec #5) An issue whose pointer file was deleted produces the deletion commit and the restore option.
- The resolver returns the states and output shape of `resolver.md`, and every row of `testing.md`'s Resolver table has a spec.

### Non-interactive CLI contract (used by `auto-plan-issue`)
- The default output is `KEY=value` lines, the repo convention, aligned with `spec_dialogue`'s contract so consumers parse one format:
  - always `STATE=none|ready|not_ready`;
  - `ready`: `HUB=` and one `PART=` line per part;
  - `not_ready`: `REASON=missing|partial|invalid`, `SOURCE_LINE=`, one `MISSING_PART=` line per missing path, and one `MESSAGE=` line: the contradiction verdict ("the issue declares a spec at `{path}` and …") with its evidence ("spec generation has not run yet", "deleted in `{commit}`", "renamed to `{new}`", "content folded into `{destination}`", or "history unavailable");
  - one `WARNING=` line per `warnings[]` entry.
- `--json` prints the full stable shape from `resolver.md` (`{ state, hub, parts[], missing_parts[], reason, source_line, warnings[] }`), plus the git evidence per missing path (`history`, `commit`, `renamed_to`, `folded_into[]`).
- Exit codes: `0` whenever a state is resolved, `not_ready` included, because the state is data. `1` is for errors only: bad arguments, a failed fetch, or an unreadable repo path. A missing or broken git never causes an error; it gives `history: unknown`.
- Writing `auto-plan-issue`'s failure prose is out of scope (#963 owns it); `MESSAGE=` gives it a ready-made explicit reason.

## Solution
The spec stays the source of truth on technical detail. These decisions fill the points the spec leaves to the implementation issue.

### Input: where the issue body comes from
- The resolver core is a library class that takes the issue **body text** and an explicit `repo_path`. It has no GitHub access, so its specs need no network.
- The CLI takes an **issue id** and fetches the live body from GitHub through the existing issue client. The GitHub body is the pointer's authority: the push guard protects it there, and `spec_dialogue` (#962) also takes `<issue_id>`. The local issue file can be stale.
- A failed fetch exits `1` (fail closed), so `auto-plan-issue` fails instead of proceeding.

### Location and invocation
- Library: `core/lib/utils/spec-hub/SpecResolver.js`, next to `SpecHubPointer.js`. `spec_dialogue` (#962) calls it in-process.
- Command: `core/lib/commands/shared/SpecResolve.js`, dispatch name `spec-resolve`.
- Shim: `arcanum/_lib/spec_resolve.sh "$REPO_PATH" <issue_id> [--json]`. It is native-only (`--native-only`) and lives in `arcanum/_lib` because several skills reference it.
- `arcanum/_lib/migration-status.json`: `"native"` to start; Docker readiness is left for later.
- A bin-level routing spec runs the shim end to end, following the native-only convention in `script-engine.md`.

### Restore ownership
- This issue ships Restore as a **library function** next to the git-evidence code: `SpecResolver#restore(commit)` or an equivalent. It checks out only the hub, its parts and the topic directory from `<commit>^`, writes only absent paths, never overwrites an existing file, returns the list of restored paths, and comes with specs.
- There is **no CLI flag** here: `spec_dialogue` (#962) wires `--restore <commit>` and prints the `RESTORED=` lines. That keeps the restore semantics tested in one place, beside the evidence that produces the commit.

### Fold provenance footer search
- Fully in scope. `fold.md` already fixes the footer format exactly (``> Folded from spec `<hub path>` by #<N>.``), so nothing depends on #946 or #968 code.
- When the hub is `missing`, the resolver scans `docs/agents/**/*.md` on the working tree for that exact hub path in the footer form and reports **every** match (file path, plus the fold issue number). The matches populate `folded_into[]` and turn the `MESSAGE=` into "content folded into `{destination}`".
- The footer pattern lives in a small shared helper under `core/lib/utils/spec-hub/`, so `spec_fold_check --verify` (#968) can reuse it. Whichever issue lands first creates it.

### Git evidence
- All git calls go through `execFile` with argument arrays, never a shell, and `--` before paths. Paths only ever come from the parser-validated pointer and the parts that passed confinement.
- `history: unknown` covers git not installed, `repo_path` not a git work tree, any git command failing, and a shallow clone (`git rev-parse --is-shallow-repository` prints `true`). In those cases the resolver never says "generation has not run", and no Restore commit is returned.
- Deletions and renames are found in one pass: `git log -M --name-status --format=<commit marker> -- docs/agents/specs/`, scoped to the specs root so it stays cheap. The first commit, newest first, whose `D` or `R` row has the path as its *old* path decides:
  - `R` on the hub (a `git mv` of the hub or of its directory): `history: deleted`, with `commit` and `renamed_to: <new hub path>`. Restore is not offered; Repoint is.
  - `D`: `history: deleted` with `commit`.
  - no event: `history: none`.
- A pathspec on the old path alone is not used, because git turns a rename into a plain `D` once the pathspec hides the new side.
- In `partial`, the same lookup runs for each missing part. A renamed *part* is reported as a removal (`deleted` with that commit), and there is no `renamed_to` for parts: the spec defines rename evidence only for the hub and its directory.
- Existence is always checked on the working tree, so a spec that is only uncommitted is `ready`.
- **Uncommitted deletion** (the path exists in `HEAD` but is absent from the working tree, checked with `git cat-file -e HEAD:<path>`): `history: unknown`. The resolver never says "generation has not run" and offers no Restore; the user can run `git checkout -- <path>` themselves. The spec's `history` values are unchanged.
- Add a Resolver spec case for this row alongside the `testing.md` table.

### Scope
**In scope**
- `SpecResolver` (library): parse the pointer with the existing `SpecHubPointer`, the three states, part-path confinement, the symlink rules, the output shape, git evidence (`history`, `commit`, `renamed_to`) and the fold-footer search.
- The Restore library function, without a CLI flag (see [Restore ownership](#restore-ownership)).
- A shared fold-footer helper under `core/lib/utils/spec-hub/`.
- The `spec-resolve` command, the `arcanum/_lib/spec_resolve.sh` native-only shim, its `migration-status.json` entry, and the matching row in `entrypoint-migration-status.md`.
- Specs for every row of `testing.md`'s Resolver table, row 79 of the Fold table (a pointer-carrying issue opened after the fold), the resolver half of row 73 (a reused topic path: every footer match is reported), and the extra cases in [Edge cases](#edge-cases).

**Out of scope**
- The TTY dialogue, the `--restore` / `--fix-path` / Repoint flags and the `RESTORED=` lines: #962.
- Wiring the resolver into `discuss-issue`, `plan-issue` and `auto-plan-issue`, including `auto-plan-issue`'s failure prose: #963.
- The push guard: #964.
- The hub `Status: Ready` check for the spec-driven split: #967 (the resolver does not read `Status`).
- `spec_fold_check` and `--verify`: #968. That issue only reuses the footer helper.
- The `docs/agents/specs.md` migration for existing repos: #969.

### Alternatives considered
The spec's [alternatives.md](docs/agents/specs/spec-first-split-flow/alternatives.md) and [resolver.md](docs/agents/specs/spec-first-split-flow/resolver.md#properties) already settle the big choices: native-only with no shell twin, no cache, and git consulted rather than guessed. These implementation alternatives were rejected:
- **Reading the body from the local issue file.** It can be stale; the GitHub body is the one the push guard protects.
- **JSON-only output.** It breaks the repo's `KEY=value` convention for skills. JSON stays available behind `--json` for the nested per-part evidence.
- **One exit code per state.** `not_ready` is a result, not a failure, and the state is already printed. Reserving non-zero exits for errors keeps "the resolver broke" separate from "the spec is not ready".
- **Restore implemented only in #962.** That would split the restore semantics from the evidence that produces the commit, and leave their tests in two places.
- **A pathspec-limited `git log --diff-filter=R -- <old path>`.** Git reports a rename as a plain deletion when the pathspec hides the new side, so the rename would never be seen.

### Edge cases
Beyond `testing.md`'s Resolver table:
- **Part link with a `#fragment` or `?query`** (`parts.md#x`): `invalid`. The target is not a bare `.md` path, and no normalisation is applied, as for the pointer.
- **Part links are resolved relative to the hub's directory**, then checked against confinement. An absolute target, `..`, or a path into another topic is `invalid`.
- **A directory-layout hub with no `## Parts` heading**: `ready` with an empty `parts[]`, the same as a single-file hub.
- **The hub path exists but is a directory, or is not a regular file**: `invalid`.
- **The hub or a part exists but cannot be read** (permissions): exit `1`, an error rather than a state. Nothing is guessed.
- **Uncommitted deletion**: `history: unknown` (see [Git evidence](#git-evidence)).
- **No pointer at all**: `STATE=none`, and no git or filesystem access beyond the body parse.

### Backward compatibility
- The change is purely additive: a new library, command and shim. No existing skill calls the resolver until #963.
- Issues without a pointer resolve to `none`, today's behaviour.
- No config keys, file shapes or existing outputs change.

### Testing strategy
- **Unit specs for `SpecResolver`** under `core/spec/`, using real temporary git repos (`git init` in a temp directory, as `core/spec/bin/*Parity_spec.js` already do):
  - commits, `git rm`, `git mv` of the hub and of the topic directory;
  - a shallow clone (`git clone --depth 1 file://…`) and a non-git directory, for `history: unknown`;
  - a symlinked hub, part and topic directory;
  - footer files under `docs/agents`, including two footers for the same hub path with different `#N`.
- **Restore specs**: only absent paths are written, an existing file is never overwritten, files come from `<commit>^`, and the call returns the list of restored paths.
- **Command spec** for `SpecResolve`, with the issue client stubbed: the `KEY=value` and `--json` output for each state, exit `1` on a failed fetch, and exit `0` on `not_ready`.
- **Bin-level routing spec** running `arcanum/_lib/spec_resolve.sh` end to end in every `engine.mode`, following the native-only convention (no parity test).

### Performance & security
- **No cache.** There is one `git log` over `docs/agents/specs/` and one scan of `docs/agents/**/*.md`, and both run only for `missing`.
- **Reads are allowlisted.** Paths come only from the parser-validated pointer and from parts that passed confinement. `invalid` reads nothing. Every path is `lstat`ed and any symlink is rejected, with no realpath exception. Every read is scoped under the explicit `repo_path`.
- **Git runs through `execFile` with argument arrays**, never a shell, and with `--` before paths, so an issue body cannot inject a git argument.
- **Output safety.** `KEY=value` values are single-line by construction, and JSON is escaped. Stripping terminal escape sequences before display is the dialogue's job (#962), not the resolver's.

### Migration needed?
No. Nothing in consuming repos changes shape. The `docs/agents/specs.md` migration belongs to #969.

### Script-driven interaction?
Not applicable. The resolver never prompts and does not own `/dev/tty`, so it has no exit-`4` `FALLBACK=chat` path. The interactive flow is #962.

### New root-level folder?
No. Everything lives under the existing `core/` (node) and `arcanum/_lib/` folders.

## Benefits
- One native implementation of the spec safety rules, shared in-process by `spec_dialogue` and through the CLI by `auto-plan-issue`, so the rules cannot drift.
- An issue body can never steer a file read: allowlisted paths only, symlinks rejected, and `invalid` reads nothing.
- Clear, factual verdicts (never generated, deleted in a commit, renamed, folded, or history unavailable) instead of a bare "file not found", so humans and automation know what to do next.
- The `not_ready` reason is explicit, so automation fails loudly instead of planning without the declared spec.
