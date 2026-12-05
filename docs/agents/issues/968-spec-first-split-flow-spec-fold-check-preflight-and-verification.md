# Issue: Spec-first split flow: spec_fold_check preflight and verification

**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)
**Implements:** [fold.md#preflight-spec_fold_check](docs/agents/specs/spec-first-split-flow/fold.md#preflight-spec_fold_check), [fold.md#post-fold-verification](docs/agents/specs/spec-first-split-flow/fold.md#post-fold-verification) · tests: [testing.md#fold](docs/agents/specs/spec-first-split-flow/testing.md#fold) · acceptance: [acceptance.md](docs/agents/specs/spec-first-split-flow/acceptance.md#acceptance-criteria) #7

## Description
Part of #945, the implementation split of the spec-first split flow (epic #938). The linked spec sections are the source of truth: the spec wins on technical detail, this issue on scope.

Add the native-only `spec-fold-check` command: the preflight the fold issue's plan runs before editing anything, and `--verify <hub path> <fold issue>`, which checks the fold PR's end state.

**In scope:**
- The command (`core/lib/commands/shared/SpecFoldCheck.js`, registered in `core/lib/core/commands.js` as native-only, like `spec-resolve`) and its thin shim `arcanum/_lib/spec_fold_check.sh`.
- The preflight (every row of the `fold.md` table) and `--verify`.
- Writing the rules this issue adds beyond the spec back into `fold.md` (preflight table and post-fold verification) and `testing.md` (Fold table): the preflight reads from the base ref, destinations under `docs/agents/specs/` are refused, a listed part absent at the base ref is refused, and the output contract (`STATUS=`/`FAIL=` lines, exit `1` on refusal).
- Its `core/spec` tree, and listing the command in `docs/agents/architecture/script-engine.md` and `entrypoint-migration-status.md` where `spec-resolve` is listed.

**Out of scope:**
- The fold procedure itself and its present-tense rewrite (#946; acceptance criterion 7's present-tense check stays manual).
- The fold-issue template (item 3b), and wiring the command into the fold issue's plan.
- The `Ready` → `Implementing` edits to the spec docs, including the "can be folded from `Ready` or `Implementing`" rule in `docs/agents/specs.md` (all in #945's status PR).

**Agents:** `node` (command, specs, `fold.md`/`testing.md` edits), `scripter` (shim).

**Dependencies:**
- Blocked by: Spec-first split flow: spec contract in docs/agents/specs.md; Spec-first split flow: canonical spec-hub pointer and shared parser.
- Blocks: #946 (fold).
- The "blocked by" links are created by #945 after the push.

## Problem
The fold deletes the spec files and their index row. If it runs while an open issue still points at the spec, with an incomplete fold map, with unlisted files in the topic directory, with a destination outside `docs/agents/`, from the wrong `Status`, or from an issue that isn't the named fold issue, content is silently lost or pointers are orphaned. The spec requires these checks to be enforced by code, not by prompt instructions (`guard.md#mechanism`), and nothing currently checks that a merged fold actually left the expected end state.

## Expected Behavior
**Interface**
- Preflight: `spec_fold_check.sh <repo_path> <hub path> <fold issue>`.
- Verify: `spec_fold_check.sh <repo_path> --verify <hub path> <fold issue>`.
- `<hub path>` must match the canonical hub shape (`SpecHubPointer`'s `HUB_PATTERN`: `docs/agents/specs/<topic>.md` or `docs/agents/specs/<topic>/specs.md`); `<fold issue>` is a bare number. Anything else is a usage error.
- Read-only in both modes: no file writes, no mutating `gh` call.

**Output contract**
- Pass: `STATUS=pass`, exit `0`.
- Refusal: `STATUS=fail`, then one `FAIL=<check>: <detail>` line per failure, exit `1`. Every check runs; failures are not short-circuited. `<check>` is one of `open-pointers`, `complete-map`, `listed-files`, `destinations`, `status`, `fold-issue` (preflight) or `spec-files`, `index-row`, `footer` (verify).
- Operational errors (usage, failed fetch, unreadable base ref) take the dispatcher's normal error path: non-zero exit with no `STATUS=` line.
- No `--json` mode: the only consumer is the fold plan.

**Preflight**
- Reads the hub, its parts and the topic directory listing from the configured safe/base ref (default `origin/main`, via `git show` / `git ls-tree`), not the working tree, so a re-run after an interrupted fold stays checkable.
- **open-pointers:** an open issue (not the fold issue, not `Epic`-labelled, not a pull request) whose body's pointer resolves to the same hub path. Reports `#N title` per issue.
- **complete-map:** every `## Parts` entry and every hub `##` section except `## Parts` and `## Fold map` has a row; every `##` section of a part mapped by section appears in some row. A single-file hub has only `hub:` units. Reports the unmapped entries.
- **listed-files:** directory hubs only. Every file under the topic directory (recursive) other than `specs.md` is listed under `## Parts`; symlinks are reported as unlisted, never followed. A listed part that is absent at the base ref is refused too.
- **destinations:** every backticked path of a non-`drop` cell (after stripping any `#fragment` and parenthesised note) starts with `docs/agents/`, has no `..` segment, is not absolute, and is not inside `docs/agents/specs/`. A destination that doesn't exist yet passes.
- **status:** passes only on `Implementing` (per #945); `Drafting` and `Ready` are refused.
- **fold-issue:** `**Folded by:**` is present and equals `<fold issue>`.

**Post-fold verification (`--verify`)**, on the fold PR's checked-out working tree:
- **spec-files:** a directory hub's topic directory doesn't exist; a single-file hub's file doesn't exist.
- **index-row:** no table row in `docs/agents/specs.md` links to the hub path (a row already gone passes).
- **footer:** at least one footer with the exact (hub path, `#<fold issue>`) pair; a footer for the same path with a different `#N` doesn't count.
- "Closed issues untouched" is not checked here; it holds because neither the command nor the fold edits issues.

**Acceptance criteria**
- (spec #7) A completed fold leaves no spec files, an updated index, provenance in `docs/agents`, and closed issues untouched.
- Every refusal row of the preflight table and every `--verify` check has a spec.
- `fold.md` and `testing.md` describe the rules added here.

## Solution
- Reuse the existing spec-hub utilities: `SpecHubMetadata` (Status, `Folded by`, Fold map; fenced code ignored), `SpecCoverage` (fold-map unit coverage), `SpecFoldFooter` (footer line and lookup, already shared with the resolver), `SpecHubPointer` (pointer parsing and the hub-path shape). Follow `SpecResolve` and `arcanum/_lib/spec_resolve.sh` for the command and shim pattern (`engine_dispatch ... --native-only`).
- Open-pointer search lists *all* open issues with pagination (the current 100-issue `IssueClient` listing is not enough) and filters bodies locally; `gh search` is not used because its tokenisation can't guarantee an exact path match. One paginated listing per preflight; `--verify` makes no network calls.
- Issue titles from GitHub are stripped of control characters before printing.
- No migration and no interaction: the command and shim are new, change no config or per-repo file, and never prompt.

**Testing** — `core/spec` for `SpecFoldCheck`, with `gitFixtureRepo` for the base ref and `fakeGhBin` for open issues:
- One example per refusal: open pointer (plus the fold-issue, `Epic` and PR exclusions); unmapped part, hub section and section-mapped part section; unlisted file, symlink and absent listed part; destination outside `docs/agents/`, with `..`, absolute, and under `docs/agents/specs/`; `Drafting` and `Ready` refused, `Implementing` passing; `Folded by` missing or different.
- Several failures reported together; a pass on a clean hub; a single-file hub.
- `--verify`: leftover file or directory, leftover index row, no footer, a footer with a different `#N` only, and a pass.
- `fakeGhBin` asserts no mutating `gh` call in any mode; usage errors exit non-zero without `STATUS=`.

## Benefits
- The fold can't destroy spec content or orphan pointers: refusals are enforced by code before anything is edited.
- The fold PR's end state is checked by machine, covering acceptance criterion 7 apart from the present-tense rewrite.
