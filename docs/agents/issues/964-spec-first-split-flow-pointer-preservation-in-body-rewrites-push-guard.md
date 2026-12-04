# Issue: Spec-first split flow: pointer preservation in body rewrites (push guard)

**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)
**Implements:** [guard.md](docs/agents/specs/spec-first-split-flow/guard.md) · tests: [testing.md#push-guard](docs/agents/specs/spec-first-split-flow/testing.md#push-guard) · acceptance: [acceptance.md](docs/agents/specs/spec-first-split-flow/acceptance.md#acceptance-criteria) #6

## Description
Part of #945, the implementation split of the spec-first split flow (epic #938). The linked spec sections are the source of truth: the spec wins on technical detail, this issue on scope.

The shared push guard preserves the `**Spec hub:**` pointer in every issue-body rewrite of the covered skills: `discuss-issue`, `enhance-issue`, `auto-new-issue`, `auto-rewrite-issue`, `arcanum-split-issue`'s parent republish, plus the spec-driven split's updates to the implementation-split issue. It re-inserts a dropped pointer verbatim and refuses a changed one unless `--allow-pointer-change` is passed.

Likely agents: node (command), scripter (shim), skill-writer (skill steps), architect (docs and spec amendment).

**Dependencies**
- **Blocked by:** Spec-first split flow: canonical spec-hub pointer and shared parser (landed: `core/lib/utils/spec-hub/SpecHubPointer.js`).
- **Blocks:** Spec-first split flow: shared spec dialogue (spec_dialogue); Spec-first split flow: split reentrancy (spec-driven implementation split); #946 (fold).
- The "blocked by" links are created by #945 after the push.

## Problem
The resolver's verdict depends on the pointer being present, so a rewrite that rebuilds the body and drops the pointer silently turns a spec-backed issue into a `none` one, and automation proceeds without the contract. Today the body-push paths are unguarded:

- `discuss-issue/steps/discuss_and_save.md`, `enhance-issue/steps/publish.md`, `auto-new-issue/steps/commit_and_sync.md` and `arcanum-split-issue/steps/discuss.md` (step 3, parent republish) call `github.sh update` → `arcanum/_lib/github_issue.sh` → the **dual** `github-issue-update` entrypoint (`core/lib/commands/shared/GithubIssue.js#update` natively, `github_issue_update_shell.sh` otherwise; `engine.mode` defaults to `shell`).
- `auto-rewrite-issue/steps/run.md` step 3 runs a raw `gh issue edit <id> --body-file <tmpfile>` from the prompt.

## Expected Behavior
Outcomes follow `guard.md#outcomes`:

| Current body | New body | Outcome |
| --- | --- | --- |
| No pointer | No pointer | Pass unchanged (`POINTER=absent`). |
| No pointer | Adds a pointer | Pass, with a warning (`POINTER=added`). |
| Pointer | Keeps it verbatim, on any line | Pass, not relocated (`POINTER=unchanged`). |
| Pointer | Drops it | Re-insert the original line at the canonical spot, warn, push (`POINTER=reinserted`). |
| Pointer | Changes it | Refuse with a non-zero exit, unless `--allow-pointer-change`. |

Plus the remaining rows of `testing.md#push-guard` (cosmetic CRLF/trailing-whitespace normalisation, fenced copy treated as dropped, invalid current pointer protected verbatim, only the first of two pointers protected, fetch failure fails closed, the override never permits a removal, closed issues behave the same, the edit race is accepted), and:

- An unreadable `<body_file>` or a non-numeric `<id>` fails before any GitHub call.
- With `--title` omitted, the title is not touched.

**Output contract**
- Stdout keeps `Updated issue #<id> on <owner/repo>`, then `POINTER=absent|unchanged|added|reinserted`, then one `WARNING=<message>` line per warning (addition, re-insertion, moved pointer).
- Refusal, fetch failure and bad arguments: exit non-zero, `arcanum: <message>` on stderr, nothing pushed.
- Interactive skills relay `WARNING=` lines to the user; `auto-*` skills log them. A refusal follows each skill's existing "fail with" path for its push step.

**Acceptance criteria**
- (spec #6) A body rewrite that would remove the pointer gets it re-inserted verbatim. A rewrite that would change it fails unless explicitly overridden. Neither case succeeds silently.
- Every covered push path (`discuss-issue`, `enhance-issue`, `auto-new-issue`, `auto-rewrite-issue`, `arcanum-split-issue`'s parent republish) pushes bodies through `issue-body-push`, and the three regression tests in `guard.md` ("Required regression tests") exist and pass.
- `issue-body-push` is listed in `arcanum/_lib/migration-status.json` and the generated `entrypoint-migration-status.md`.

## Solution
**A new native-only command, `issue-body-push`**, with shim `arcanum/_lib/issue_body_push.sh`, dispatched via `engine_dispatch --native-only` (same pattern as `spec-resolve`, #961):

```bash
arcanum/_lib/issue_body_push.sh <repo_path> <id> <body_file> [--title <title>] [--allow-pointer-change]
```

- In one process it fetches the current body, runs the guard (pointer extraction via `SpecHubPointer.js`, the resolver's parser), and PATCHes the issue: the body always, the title only with `--title`. Guard and push in one process keep the check enforced by code and narrow the race window.
- Every covered push path switches to it, replacing `github.sh update` / the raw `gh issue edit`. `github-issue-update` itself is left unchanged.
- `migration-status.json` gets `"issue-body-push": "native"`; `entrypoint-migration-status.md` is regenerated; `script-engine.md`'s native-only list names it.
- Skill steps that redraft a body gain a one-line instruction to keep the `**Spec hub:**` line verbatim, so re-insertion stays the exception. No write-back of a re-inserted pointer to the local file: GitHub is the resolver's source of truth.

**`arcanum-split-issue` coverage (confirmed).** `guard.md` lists it as not covered because it "creates bodies", but its `discuss.md` step 3 republishes the parent body, which can carry a pointer. It is covered, and `guard.md`'s "Covered skills" section is amended accordingly. The spec-driven split's Coverage-table updates (`reentrancy.md`) are implemented by the split-reentrancy issue and simply use `issue-body-push`.

**`--allow-pointer-change`.** Added to the command and tested here. No skill passes it yet: wiring the Fix and Repoint dialogue options (`dialogue.md#options`) belongs to the spec_dialogue issue. The override permits a change, never a removal.

**Rejected alternatives**
- Guard inside `GithubIssue#update`: the entrypoint is dual and defaults to shell, so default installs would bypass a native-only guard; a shell twin would break "one native-only command, one parser".
- Making `github-issue-update` native-only: breaks the "existing entrypoints stay dual" policy (#680).
- A check-only command before the skill's own push: skippable (an instruction, not code) and widens the fetch-to-push race.

**Testing**
- Command spec under `core/spec/lib/...` with `fakeGhBin` serving the current body and recording the PATCH: the three required regression tests plus every testable row of `testing.md#push-guard`; no PATCH on refusal or fetch failure.
- Shim routing spec `core/spec/bin/issueBodyPushEngineDispatch_spec.js`.
- Changed skill step files go through the skill-reviewer.

**Other concerns**
- Performance: one extra GitHub read per body push. Security: fetch failure fails closed (unlike the queue-entry dependency fetch); the re-inserted line is copied verbatim from GitHub and never executed or used as a path.
- No per-repo migration, no interaction (never opens `/dev/tty`), no new root-level folder.

**Out of scope:** wiring `--allow-pointer-change` into dialogue options; the spec-driven split's Coverage updates; local-file write-back; changing or removing `github-issue-update`; creation paths (`arcanum-create-issue`, `auto-new-issue`'s mint, sub-issue creation).

## Benefits
- A spec-backed issue can no longer silently lose its pointer, which the spec names as the greatest risk to the feature.
- One code-enforced guard and one parser shared with the resolver: no drift, and no reliance on prompt instructions.
