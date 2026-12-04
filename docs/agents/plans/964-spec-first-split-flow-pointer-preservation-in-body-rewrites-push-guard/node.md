# Node Plan: Spec-first split flow: pointer preservation in body rewrites (push guard)

Main plan: [plan.md](plan.md)

## Shared contracts

Produces the `issue-body-push` native command (registry entry, `run(id, file, ...flags)` signature, stdout `Updated issue #<id> on <repo>` / `POINTER=...` / `WARNING=...` lines, non-zero exit with nothing PATCHed on every failure) exactly as defined in [plan.md](plan.md#shared-contracts). The scripter's shim forwards `"$REPO_PATH" <id> <body_file> [flags]` to it.

## Implementation Steps

### Step 1 — `IssueBodyPush` command and guard
Create `core/lib/commands/shared/IssueBodyPush.js`, modelled on `SpecResolve.js` (constructor `(repoContext, { githubIssueService, origin })`, injectable collaborators):

1. Validate arguments: numeric `id`, a `file`, flags limited to `--title <value>` and `--allow-pointer-change`; otherwise throw the usage error.
2. Read the new body with `githubIssueService.readBody(file)` **before** any GitHub call.
3. Fetch the current issue with `issueClient(repoPath).getIssue(id)`; any rejection propagates (fail closed — nothing pushed).
4. Run the guard as a pure static helper (either a private method or a small `core/lib/utils/spec-hub/SpecPushGuard.js`, preferred so it can be unit-tested without I/O), using `SpecHubPointer.parse` on both bodies and `SpecHubPointer.insert` for re-insertion:
   - Compare the current `match.normalized` with the new body's first match after normalising cosmetic differences (strip `\r`, trailing whitespace).
   - No current pointer: pass through; if the new body has one → `added` + warning; else `absent`.
   - Current pointer present, new first match equal → `unchanged` (warn when it is not canonical; never relocate).
   - New body has no unfenced match (dropped, or only inside a fence) → re-insert the **original** `sourceLine` (trimmed of `\r`) with `SpecHubPointer.insert` → `reinserted` + warning. This also applies under `--allow-pointer-change` (the override never permits a removal).
   - New first match differs → throw a refusal error unless `--allow-pointer-change`; with the override, pass and report `POINTER=changed`.
   - Invalid current pointers are protected verbatim (compare lines, never validity). Only the first current match is protected.
5. PATCH with `issueClient.updateIssue(id, { title, body })`, sending `title` only when `--title` was given (adjust `IssueClient#updateIssue` to omit an undefined title explicitly, and document it).
6. Return the stdout lines (repo from `Origin#resolve`, as `GithubIssue#update` does). Strip `\r`/`\n` from `WARNING=` values like `SpecResolve` does.

Register `'issue-body-push'` in `core/lib/core/commands.js` (alphabetical position, plus the header comment's list of `context: 'repo'` commands that mentions `spec-resolve`).

### Step 2 — Specs
- `core/spec/lib/utils/spec-hub/SpecPushGuard_spec.js` (if extracted) covering every testable row of `docs/agents/specs/spec-first-split-flow/testing.md#push-guard`: addition; drop with an H1 body, a no-H1 body and an empty body (empty becomes the pointer line alone); moved-but-verbatim (pass, not relocated, warns); CRLF/trailing-whitespace only (passes); pointer moved into a fenced block (re-inserted, fenced copy stays); invalid current pointer protected verbatim; two current pointers (only the first protected; keeping the first and adding another passes); `--allow-pointer-change` with a drop (re-inserted); changed pointer with and without the override.
- `core/spec/lib/commands/shared/IssueBodyPush_spec.js` with a stubbed `issueClient` (as `SpecResolve_spec.js` does): the three required regression tests from `guard.md` ("drop gets it back", "change without override fails", "no-pointer body untouched") named explicitly; fetch failure → rejects and `updateIssue` never called; refusal → `updateIssue` never called; unreadable file → rejects before `getIssue`; usage errors; `--title` omitted → no title in the PATCH; closed issue behaves the same; output lines.
- `core/spec/bin/issueBodyPushEngineDispatch_spec.js`, modelled on `specResolveEngineDispatch_spec.js`: routes through the real shim in `shell`, `native` and `docker` modes (docker: native on the host with the not-docker-ready warning). Add an `issue-body-push` scenario to `core/spec/support/utils/fakeGithubApiFetchPreload.js` that serves `FAKE_FETCH_ISSUE_BODY` on `GET .../issues/<id>` and records the `PATCH` payload to `FAKE_FETCH_PATCH_FILE`, so the spec asserts the re-inserted body that was pushed.

## Files to Change
- `core/lib/commands/shared/IssueBodyPush.js` — new command.
- `core/lib/utils/spec-hub/SpecPushGuard.js` — new pure guard helper (recommended).
- `core/lib/utils/github/IssueClient.js` — `updateIssue` omits `title` when undefined.
- `core/lib/core/commands.js` — registry entry and header comment.
- `core/spec/lib/utils/spec-hub/SpecPushGuard_spec.js`, `core/spec/lib/commands/shared/IssueBodyPush_spec.js`, `core/spec/bin/issueBodyPushEngineDispatch_spec.js` — new specs.
- `core/spec/support/utils/fakeGithubApiFetchPreload.js` — `issue-body-push` scenario.
- `core/spec/lib/utils/github/IssueClient_spec.js` (if present) — title-omitted case.

## CI Checks
- `core`: `make core-check` (lint + tests; CI jobs run `yarn lint` and `yarn test` in `core/`).

## Notes
- `docs/agents/specs/.../testing.md` names `fakeGhBin`; the native command fetches over REST, so the fake-fetch preload is the right seam. Mention this in the PR.
- `POINTER=changed` is only reachable with `--allow-pointer-change`, which no skill passes yet.
- The `routing spec` depends on the scripter's shim; land both in the same PR.
