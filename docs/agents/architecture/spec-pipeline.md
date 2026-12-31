# Spec Pipeline

The runtime contract of the spec pipeline: how an issue points at its spec, how the pointer is resolved and protected, how skills react when the spec is not there, how the "blocked by" ordering keeps a spec cycle in sequence, how the spec-driven split turns a finished spec into implementation issues, and how the fold ends the cycle.

The lifecycle of a pipeline spec and the three split flows are described in [Spec lifecycle and flows](../flow.md#spec-lifecycle-and-flows). The hub format, the hub fields, the `## Fold map` syntax and the `Status` vocabulary are defined in [Pipeline specs](../specs.md#pipeline-specs).

The engine behind every command here is native-only (see [Script Engine](script-engine.md)): each entrypoint is a thin `*.sh` shim that calls `engine_dispatch --native-only`, backed by one `core/lib` command and its `core/spec` tree. The shared pieces live in `core/lib/utils/spec-hub/`.

## Issue-to-spec pointer

Every issue body of a spec-carrying flow carries one canonical line that points at the spec hub. The generation issue creates the file at that path; every other issue only reads it.

**Format.**

- The pointer is a line of its own that starts, at column 0, with the literal key `**Spec hub:** ` (matched by `^\*\*Spec hub:\*\* `, case-sensitive).
- Its value is a single Markdown link whose text and target are the same repo-relative **hub** path: `docs/agents/specs/<topic>.md` or `docs/agents/specs/<topic>/specs.md`.
- The issue never lists parts. They are discovered by reading the hub.

A body with no H1 (a split sub-issue, whose title lives only on GitHub):

```markdown
**Spec hub:** [docs/agents/specs/<topic>/specs.md](docs/agents/specs/<topic>/specs.md)

## Context
...
```

A body that opens with an H1 (an epic):

```markdown
# <Issue title>

**Spec hub:** [docs/agents/specs/<topic>/specs.md](docs/agents/specs/<topic>/specs.md)

## Context
...
```

**Value rules.** The link text is the value that counts. The link is deliberately not clickable on GitHub: a repo-relative path stays portable across forks and hosts, and no host, owner or branch is ever parsed out of an issue body. A pointer is `invalid` when:

- the value is not a single `[text](target)` link, or its target is written in angle brackets (`malformed_link`);
- text follows the link on the same line (`trailing_text`); trailing whitespace and a CRLF line ending are not text;
- the link text and target differ (`text_target_mismatch`);
- the path is not a canonical path under the allowlist root `docs/agents/specs/`: it is absolute, contains `..`, `./` or `//`, or ends with `/` (`outside_allowlist`);
- the path is not a hub shape, for example a part such as `docs/agents/specs/<topic>/flows.md`, or a `<topic>` that is not a single kebab-case segment matching `[a-z0-9]+(-[a-z0-9]+)*` (`not_hub_shape`).

Paths are never normalised: a non-canonical path is rejected, not repaired. The validation runs before any file read.

**Placement.**

- The canonical spot is the first non-blank line of the body or, when the body opens with an H1, the first non-blank line after that H1.
- Emitters (the split and the body templates) write the pointer there. The [push guard](#push-guard) re-inserts a dropped pointer at the same spot.
- A normal split of a pointer-carrying issue copies the pointer line verbatim into each sub-issue at that spot (see [Split reentrancy](#split-reentrancy)).
- A pointer found anywhere else is still honoured, and so is the first of several pointer lines; each of these cases adds an entry to the resolver's `warnings[]`.

**Parser.** One parser, `core/lib/utils/spec-hub/SpecHubPointer.js`, is shared by the resolver, the push guard, the dialogue and the fold preflight, so they cannot drift.

- It scans the whole body, and the first match wins.
- Lines inside fenced code blocks (```` ``` ```` and `~~~`, opened with up to three spaces of indent) are skipped, so an example pointer inside a fence never makes an issue `invalid`.
- Indented code and `> ` quotes need no special rule: they already fail the column-0 anchor of the key.
- It also builds the canonical line for a hub path (`format`) and inserts a line at the canonical spot (`insert`), keeping the body's CRLF line endings when it uses them.

> Folded from spec `docs/agents/specs/spec-first-split-flow/specs.md` by #946.

## Resolver

The resolver (`core/lib/utils/spec-hub/SpecResolver.js`) decides, from an issue body's pointer, whether the declared spec can be read.

**Safety criterion.** The claim matters, not the file. Proceeding without a spec is safe when the issue makes no claim. A declared spec that is absent or incomplete is the unsafe case: the issue asserts a technical contract, and the implementation would run without it. So:

- no pointer: silent, and the skill proceeds as it always has;
- a pointer and a complete spec: the skill reads it;
- a pointer and an absent, incomplete or suspicious path: nothing is read, and a human decides.

The anomaly reported is the contradiction ("the issue declares a spec at `{path}` and that file does not exist"), not a missing file.

**States.** The resolver returns one of three states:

- `none`: no pointer line. Silent; proceed.
- `ready`: the hub exists and every part it lists exists. Read and proceed.
- `not_ready`: read nothing. It carries a `reason`: `missing` (the hub is absent), `partial` (the hub exists, some parts are absent) or `invalid` (the pointer, the hub or a part link is rejected).

The spec-driven split additionally requires the hub's `Status` to be `Ready` (see [Split reentrancy](#split-reentrancy)).

**Part paths.**

- Only the links under the hub's `## Parts` heading are parts. Links elsewhere in the hub are ignored.
- A part link must be a bare relative `.md` path: no scheme, no leading `/`, no `..`, no `#fragment`, no `?query`, no whitespace or control characters. It is resolved against the hub's directory and must stay under the spec's own root, `docs/agents/specs/<topic>/`.
- A single-file hub (`docs/agents/specs/<topic>.md`) has no `## Parts`, so `parts[]` is empty. A single-file hub that does list a part is `invalid`.
- A rejected part link, a part that is a directory, or a part that is not a regular file makes the pointer `not_ready` with `reason: invalid`, and nothing is read.
- A part listed twice is deduplicated silently.

**Symlinks.** The resolver `lstat`s every segment of every path it would read, from the repository root down (the hub, each part and the folders above them). Any symlink makes the pointer `not_ready` with `reason: invalid`. There is no realpath-containment exception: a symlink that resolves inside the spec root is rejected too.

**Output shape.**

```text
{ state, hub, parts[], missing_parts[], reason, source_line, warnings[], evidence }
```

The shape is stable; skills and humans both consume it. `source_line` is the raw pointer line. `evidence` maps each missing path to its [git evidence](#git-evidence-for-missing): `{ history, commit, renamed_to, folded_into }`, where `history` is `none`, `deleted` or `unknown`, `commit` is the deletion commit, `renamed_to` is the new hub path of a renamed hub, and `folded_into` lists the fold provenance footers found. In `partial`, the evidence is reported per missing part.

**Properties.**

- **A single implementation.** The resolver is a native command shared by cross-skill reference; there is no shell twin.
- **No cache.** The invalidation surface is not worth a few milliseconds of file reads.
- **An explicit repository path.** Every read is scoped under it.
- **`invalid` never reads.** The allowlist exists so that an issue body cannot steer a file read.
- **Working-tree existence.** Existence is checked on the working tree, so a spec that exists only in the working tree (uncommitted) is `ready`.

### Git evidence for missing

For every absent path (the hub in `missing`, each missing part in `partial`), `core/lib/utils/spec-hub/SpecGitEvidence.js` consults git and reports facts. It never infers why the file is absent and never judges whether a deletion was legitimate, because the fold deletes specs on purpose.

- One history walk (`git log -M --name-status` over `docs/agents/specs/`) finds the deletions and renames.
- No deletion or rename of the path (`history: none`): the spec never existed, so "spec generation has not run yet".
- A deletion commit exists (`history: deleted`, with `commit`): the spec existed and was removed, and the dialogue offers restoration.
- A rename of the hub (a `git mv` of the hub or of its directory, to another hub-shaped path) is reported as `history: deleted` with the renaming `commit` and `renamed_to: <new hub path>`. The reason stays `missing`. The dialogue then offers to update the pointer instead of a restore.
- `history: unknown` when the history cannot be read: not a work tree, a shallow clone, git unavailable or failing, or a path still present in `HEAD` (an uncommitted deletion). The resolver never reports "spec generation has not run yet" here, and Restore is not offered.

When the hub itself is `missing`, the resolver also searches every `.md` file under `docs/agents/` (not following symlinks) for the [provenance footer](#provenance-footer) of that hub path. A match turns a bare not-found into "spec removed; content folded into `{destination}`", and every match is reported. The footers are not searched in `partial`: the hub exists then, so a footer naming it belongs to an older fold of a reused topic path.

### Restore semantics

Restore (`core/lib/utils/spec-hub/SpecRestore.js`) writes back the spec files of a deletion commit.

- It reads only the spec's own root (the topic directory, or the single-file hub) from the parent of the deletion commit, and only its regular files. In `partial` it restores only the missing parts.
- It writes only absent paths and never overwrites an existing file, including one that appears while it runs.
- It refuses a commit that is not a sha, any path outside the spec's root, and a target below a symlink or a file. Nothing is written when a check fails.
- It does not touch the git index, commit, revert issues or commits, or re-add the `specs.md` index row. The restored files are left uncommitted.

> Folded from spec `docs/agents/specs/spec-first-split-flow/specs.md` by #946.

## Plan stamp and drift check

A plan records the spec it was built from, and the revision of that spec at planning time. A native command later compares that revision with the current one, so a spec that changed after planning is detectable.

**Revision.** The revision is a content hash, not a commit SHA, so it also covers uncommitted spec files and does not need git.

- Format: `sha256:<64 lowercase hex>`.
- Input: sha256 over the hub followed by each part, in the order the [resolver](#resolver) lists them (`hub`, then `parts[]`).
- For each file, the hashed input is `<repo-relative path>\n<byte length>\n<content>`. Content, part order and part path all change the hash, and two files cannot collide by concatenation.

**The stamp line.** `auto-plan-issue` and `plan-issue` write it right after the `Spec:` line, from the value printed by the stamp mode below, never by hand. The `Spec:` line itself is copied verbatim from the same output (`SPEC_LINE=`), so its link is always the canonical repo-relative hub path, never one relative to the plan file:

```markdown
Spec: [<hub title>](docs/agents/specs/<topic>/specs.md)
Spec revision: `sha256:<hex>`
```

The pair sits where the plan records the spec: `## Context` of the file that holds it, or `## Overview` of `plan.md` for a split plan or a single-owner pointer. A plan written without a spec has neither line.

**Commit validation.** Before staging, `commit_plan.sh` checks every line starting with `Spec:` in every top-level `<plan_dir>/*.md` file (`plan.md` first, then the rest sorted). Each must be `Spec: [<title>](<hub path>)` with a canonical repo-relative hub path; the first offending line fails the run, naming its file.

**The command.** `spec-drift` is native-only (`core/lib/commands/shared/SpecDrift.js`), reached through a shim with the same shape as the resolver's:

```bash
arcanum/_lib/spec_drift.sh <repo_path> <plan_dir>
arcanum/_lib/spec_drift.sh <repo_path> --stamp <hub_path>
```

It never touches GitHub or git. `<plan_dir>` is relative to `<repo_path>`, or absolute.

- **Stamp mode** prints exactly two lines, `REVISION=sha256:<hex>` then `SPEC_LINE=Spec: [<hub title>](<hub_path>)`, and exits 0 when the hub resolves `ready`. `<hub title>` is the hub's first H1 without a leading `Spec: ` and without brackets, or the topic slug when there is none. When the hub is missing or partial, or the path is invalid, it exits 1 with `arcanum: <message>`.
- **Check mode** reads the `Spec:` and `Spec revision:` lines of the plan, resolves the hub, and always prints four lines, then exits 0:

```text
PLAN_SPEC=<hub path or empty>
PLAN_REVISION=<sha256:... or empty>
CURRENT_REVISION=<sha256:... or empty>
DRIFT=none|changed|unstamped|no_spec|missing
```

`CURRENT_REVISION` is filled whenever the hub resolves `ready`, including for `unstamped`.

**Where it reads.** `<plan_dir>/plan.md` first. When it has no `Spec:` line, the first other `<plan_dir>/*.md` file (sorted) that has one, which covers the single-owner pointer plan and keeps a split plan working. The `Spec:` line is matched by `^Spec: \[[^\]]*\]\(([^)\s]+)\)` and the stamp by ``^Spec revision: `(sha256:[0-9a-f]{64})` ``, both at column 0, and the first match wins.

**`DRIFT` states**, in precedence order:

| State | Meaning |
| --- | --- |
| `no_spec` | The plan has no `Spec:` line. |
| `missing` | The resolver says `not_ready` with reason `missing` or `partial`. |
| `unstamped` | The plan has a `Spec:` line and no `Spec revision:` line. |
| `changed` | The stamped revision differs from the current one. |
| `none` | The stamped revision equals the current one. |

**Errors** (exit 1, `arcanum: <message>` on stderr): a wrong argument count or an unknown flag, no `plan.md` in `<plan_dir>`, a hub path that is not a hub shape, or a resolver result of `not_ready` with reason `invalid`.

**Scope.** The command only reports. It does not compare the plan's hub with the issue's pointer (that goes through the resolver), and it does not decide what to do on drift: that is the [fix-step preflight](#fix-step-preflight). A plan without a stamp reports `unstamped`; there is no migration of existing plans. A stamp is only ever rewritten by [`plan-recovery --restamp`](#stale-plan-recovery), never by hand.

## Fix-step preflight

`auto-fix-issue` must not change code against a spec that moved since the plan was written, nor one the issue declares but the repo cannot back. The `spec-preflight` command composes the [resolver](#resolver) and the [drift check](#plan-stamp-and-drift-check) into one verdict, so the skill never decides on its own.

**The command.** `spec-preflight` is native-only (`core/lib/commands/shared/SpecPreflight.js`), reached through a shim of the same shape as the resolver's:

```bash
arcanum/_lib/spec_preflight.sh <repo_path> <issue_id> <plan_dir>
```

`<plan_dir>` is repo-relative, as `resolve_plan_paths.sh` prints `PLAN_DIR`. It fetches the live issue body (the pointer's authority) and its labels, resolves the body, and reads the plan through `SpecDrift`. The labels are read for one exemption only (rule 1b below). For every verdict it exits 0. Its first two stdout lines are always:

```text
PREFLIGHT=ok|fail
SUMMARY=<summary, empty when ok>
```

On `PREFLIGHT=ok` it also prints the spec paths the resolver validated, so a consumer never derives them itself:

- `HUB=<repo-relative hub path>`: the resolver's `result.hub`. Empty when the issue has no pointer (rule 2 below).
- One `PART=<repo-relative part path>` line per entry of the resolver's `result.parts`, in that order. A single-file hub, and an issue without a pointer, have none.
- On `PREFLIGHT=fail` neither is printed: the output is exactly the two lines above.

```text
PREFLIGHT=ok
SUMMARY=
HUB=docs/agents/specs/topic/specs.md
PART=docs/agents/specs/topic/api.md
PART=docs/agents/specs/topic/storage.md
```

Paths are written as the resolver returns them, with no quoting; any `\r` or `\n` in them is replaced by a space, as in `SUMMARY`. They exist so the consumer reads only resolver-validated files, never a path taken from issue-body or hub text, and never a second resolver call that could disagree with the preflight.

**Errors** (exit 1, `arcanum: <message>` on stderr): a wrong argument count or a non-numeric issue id, a failed issue fetch, no `plan.md` in `<plan_dir>`, or a hub path read from the plan that is not a hub shape. An invalid pointer in the **issue** is not an error: it is rule 1 below.

**Verdict**, first matching row wins. `<hint>` is `; run /plan-issue <issue_id> to re-plan or re-stamp`. Hubs are compared as exact repo-relative strings.

| # | Issue pointer | Plan | Verdict | `SUMMARY` |
| --- | --- | --- | --- | --- |
| 1 | `not_ready` | any | `fail` | `spec not ready: <REASON> at <path>; <MESSAGE>` |
| 1b | `not_ready` (`missing`, hub evidence `history: none`), issue carries the `Spec Generation` label | not read | `ok` | empty |
| 2 | `none` | no `Spec:` line | `ok` | empty |
| 3 | `none` | `Spec:` line | `fail` | `spec changed since planning: <plan hub><hint>` |
| 4 | `ready` | no `Spec:` line | `fail` | `spec changed since planning: <issue hub><hint>` |
| 5 | `ready` | `Spec:` hub differs from the issue hub | `fail` | `spec changed since planning: <issue hub><hint>` |
| 6a | `ready`, same hub | drift `none` | `ok` | empty |
| 6b | `ready`, same hub | drift `unstamped` | `ok` | empty |
| 6c | `ready`, same hub | drift `changed` | `fail` | `spec changed since planning: <issue hub><hint>` |
| 6d | `ready`, same hub | drift `missing` | `fail` | `spec changed since planning: <issue hub><hint>` |

Row 1b takes precedence over row 1 for this one case: a `not_ready`/`missing` result whose hub has no git history at all, on an issue tagged `Spec Generation`, is not a failure — it is the request to generate that very spec.

Rule 1's summary is byte-identical to the one `auto-plan-issue` builds by hand: `<REASON>` and `<MESSAGE>` are `spec-resolve`'s `REASON=` and `MESSAGE=`, and `<path>` is the link target of the pointer line. The plan is not read for rule 1. An unstamped plan passes (6b): there is no migration of existing plans.

**The generation exemption (1b)** is a four-part test: `result.state === 'not_ready'`, `reason: 'missing'`, the hub's git evidence `history: 'none'`, and the issue carries the `Spec Generation` label (see [issue-tags.md#spec-type-labels](issue-tags.md#spec-type-labels) for where that label is defined). It is exactly this narrow: it never covers `partial`, `invalid`, `history: 'deleted'` (a folded or renamed spec) or `history: 'unknown'`. It self-tightens the moment the hub exists on disk, because the next preflight call then resolves `ready` and falls through to rows 2–6 unchanged.

**The hint** names the supported recovery: `plan-issue`'s stale-plan step, which runs [`plan-recovery`](#stale-plan-recovery) to re-plan or re-stamp the plan against the current spec.

**Who uses it.** `auto-fix-issue` runs it after the branch bootstrap on every run, resumes included (except when the PR is already published), and on `fail` ends with `<SUMMARY>` unchanged as the finish-report summary. On `ok` it keeps `HUB` and `PART` for Steps 3 to 5 (see [`auto-fix-issue` consumption](#auto-fix-issue-consumption)); because the preflight re-runs on every resume, they are always fresh. `auto-resolve-issue` also runs it in the PR phase, once per actionable batch (see [`auto-resolve-issue` PR-phase consumption](#auto-resolve-issue-pr-phase-consumption)). The orchestrators (`auto-resolve-issue`, `auto-fix-all`) recognise a failed fix step by the prefix the summary starts with and treat it as `spec-blocked`. The prefixes are the contract: `spec not ready:`, `spec scope divergence:` and `spec changed since planning:`. The text after the prefix, hint included, may change.

## `auto-fix-issue` consumption

`auto-fix-issue` consumes the spec in three layers, all through `spec-preflight`, so the skill itself holds no spec logic.

- **Preflight and drift.** Step 2b runs the [fix-step preflight](#fix-step-preflight), which composes the [resolver](#resolver) and the [drift check](#plan-stamp-and-drift-check). A `fail` ends the run before any code changes.
- **Dispatch context.** When `HUB` is non-empty, every implementer receives the repo-relative hub path and every `PART` path: each specialist on the first dispatch, the architect when it implements an unowned plan itself, the Step 5 review, and every re-dispatch. The implementer reads the hub in full, then the parts its plan's files or steps touch, judged from the hub's description of each part, and reads the part when in doubt. Plans do not list parts per agent. With an empty `HUB` the instructions are unchanged, so an issue without a spec behaves exactly as before.
- **Precedence.** The spec wins on technical detail. The issue and the plan win on scope.
- **Technical-detail note.** When an implementer follows the spec over the plan, it records each difference on its own line in the `<optional body>` of `commit_change.sh`: `Spec over plan: <what the plan said> -> <what the spec says, and what was done>`. Nothing is added to the PR body. The Step 5 review checks that every such deviation carries the line.
- **Scope divergence.** If the plan requires work the spec rules out, or the spec requires work the plan excludes, the implementer stops without committing the divergent work and reports blocked with a single-line reason, `spec scope divergence: <description>`. The skill fails with that reason as the whole finish-report summary, verbatim, the same exception as a `PREFLIGHT=fail` summary. When several implementers report one in the same round, the prefix is kept once and the descriptions are joined with `; `, in `list_plan_agents.sh` order. The architect's own review, or a re-dispatched agent, can raise it too. Commits already pushed by other specialists stay on the branch; recovery is the user's, by re-planning or fixing the spec. The orchestrators already treat the prefix as `spec-blocked`.

## `auto-resolve-issue` PR-phase consumption

After the PR is published, `auto-resolve-issue` (and `auto-fix-all`, which reuses its `process_one_issue.md`) re-dispatches implementers for review rounds. `auto-fix-issue`'s Step 2b does not run before them, so the PR phase runs its own preflight. The shared step is the `Spec preflight and context` section of `auto-resolve-issue/steps/handle_comment.md`.

- **Where.** Actionable PR comments (`handle_comment.md`) and both CI-failure dispatch branches of `process_one_issue.md` (after `wait_ci.sh` and after `wait_ci_and_merge.sh`) run the [fix-step preflight](#fix-step-preflight) once per batch or round, right before its first dispatch, with `PLAN_DIR` from `auto-fix-issue/scripts/resolve_plan_paths.sh`. A batch with only questions skips it. In a mixed batch, the questions are answered first, so a spec failure never leaves them unanswered. The Step 1 merge-conflict dispatch never runs it: resolving a merge is not plan work. Because it runs per batch, a run resumed after `ScheduleWakeup` re-checks the spec on its next batch with no extra rule.
- **Dispatch context.** The same as for [`auto-fix-issue`](#auto-fix-issue-consumption): with a non-empty `HUB`, every dispatch in the batch, and the architect's own work, gets the hub and `PART` paths and the reading rule, taken by reference from `auto-fix-issue/steps/dispatch_agents.md`'s Spec context section. With an empty `HUB` the instructions are unchanged.
- **Comment precedence.** A PR comment is an explicit request from the PR owner, so on comment dispatches the owner's comment wins over the spec on technical detail. The implementer records each difference on its own line in the `commit_change.sh` body: `Comment over spec: <what the spec says> -> <what the comment asked, and what was done>`. Where the comment is silent, the spec still wins over the plan, with `Spec over plan:` lines. Scope is unchanged: work a comment asks for that the spec rules out, or spec work the issue or plan excludes, is a `spec scope divergence:`. CI-failure dispatches have no owner request and keep the base rule.
- **Outcome.** `PREFLIGHT=fail` dispatches nothing for the batch and ends the run as `OUTCOME=spec-blocked` with the `SUMMARY` verbatim, which covers a spec edited while the PR is open (`spec changed since planning:`). A scope divergence ends it the same way, with the prefix kept once and the descriptions joined with a semicolon and a space. A preflight exit 1 is not a spec failure: it ends as `OUTCOME=blocked AGENT=architect`. `process_one_issue.md` passes `spec-blocked` up to the coordinators, which already end with a `failed` closing report. The PR stays open, commits already pushed stay on the branch, the issue keeps its `working` tag, and recovery is the user's (`/plan-issue <id>`).

## Stale-plan recovery

A plan the [fix-step preflight](#fix-step-preflight) blocks with `spec changed since planning:` stays blocked on every rerun: `auto-plan-issue` never re-plans an existing plan (#939), and the orchestrators treat the prefix as `spec-blocked` without asking. The supported way back is `/plan-issue <id>`, interactive only. Its [stale-plan step](../../../plan-issue/steps/stale_plan.md) runs on an existing plan, after the [spec dialogue](#spec-dialogue) and before the overview. `auto-plan-issue` never calls it.

**Reaching the plan.** Issue and plan files live only on `issue-<id>`. Before resolving plan paths, `plan-issue` runs `auto-fix-all/scripts/checkout_from_main.sh <repo_path> <id> --if-exists`. When neither `issue-<id>` nor `origin/issue-<id>` exists, it prints `BRANCH=issue-<id>` and `STATUS=absent`, exits 0 and does nothing else. Otherwise it behaves as without the flag (`STATUS=ok|conflict`).

**The command.** `plan-recovery` is native-only and host-only (`core/lib/commands/shared/PlanRecovery.js`), because it needs the real `/dev/tty`, like `spec-dialogue`:

```bash
arcanum/_lib/plan_recovery.sh <repo_path> <issue_id> <plan_dir> [--diff | --restamp | --replan]
```

`<plan_dir>` is repo-relative, as `resolve_plan_paths.sh` prints `PLAN_DIR`. The action flags are mutually exclusive.

**What counts as stale.** Exactly what the preflight calls stale, computed by `SpecPreflight` in-process, so the two cannot disagree: `PREFLIGHT=fail` with a summary starting `spec changed since planning:`. `KIND` names the row:

| `KIND` | Preflight rows | Meaning |
| --- | --- | --- |
| `revision` | 6c | Same hub, drift `changed`. |
| `hub` | 3, 4, 5, 6d | The pointer was removed, the plan has no `Spec:` line, the hub differs, or the spec is missing. |

A `spec not ready:` verdict is not stale here: the spec dialogue that runs before already handled it. An unstamped plan (6b) is not stale.

**Options**, offered only when stale, in this order:

- **Re-plan** (`replan`): always offered. Removes everything inside `<plan_dir>` and leaves the empty directory, as `resolve_plan_paths.sh` leaves it for a new plan. The skill reads the old plan first, for context only, then continues down the new-plan path, stamp included.
- **Re-stamp** (`restamp`): only for `KIND=revision`. Rewrites every column-0 `Spec revision:` line in the top-level `<plan_dir>/*.md` files with the current revision (the value [stamp mode](#plan-stamp-and-drift-check) prints), leaving everything else alone, then re-checks that the drift is `none`. For `KIND=hub` the plan was derived from a different spec or none: accepting it as is would mean adding, moving or removing lines, so only re-plan is offered.
- **Keep** (`keep`): leaves the plan unchanged. It still fails the preflight.
- **Chat** (`chat`).

Changed plan files, deletions included, are committed and pushed by `plan-issue`'s usual commit step (`commit_plan.sh` stages the whole directory). The old plan stays in git history.

**Diff baseline.** The plan stores only a hash, so the old spec is read from git. The baseline is `git log -1 --format=%H -- <plan_dir>`, and the diff is `git diff <baseline> -- <files>`, where the files are the current hub and its parts plus, when it differs and still exists, the plan's hub. It covers uncommitted edits. With no baseline (a plan never committed) there is no diff, and the command says so.

**Output and exits.**

- No flag, not stale: `STALE=false`, exit `0`, no prompt.
- No flag, stale, with a TTY: the summary and the sanitized diff on the TTY, then the menu. A choice is carried out, then the output lines below, exit `0`. `chat` prints `STALE=true`, `KIND=` and `CHOICE=chat`, exit `3`.
- No flag, stale, no TTY: `STALE=true`, `KIND=`, `FALLBACK=chat`, one `MESSAGE=` per summary line and one `OPTION=<id>` per offered option in menu order, exit `4`. The skill asks the same options through `AskUserQuestion` and re-invokes with the matching flag (see [Per-Repo Migrations](per-repo-migrations.md#script-driven-interaction)).
- `--diff`: the raw diff, or `no baseline: the plan was never committed`, exit `0`.
- `--restamp` / `--replan`, and a menu choice: `STALE=true`, `KIND=`, `CHOICE=<replan|restamp|keep>`, plus `RESTAMPED=<path>` per rewritten file and `REVISION=<sha256:...>` for `restamp`, or `REMOVED=<plan_dir>` for `replan`, exit `0`. An action the current state does not allow (not stale, or `--restamp` with `KIND=hub`) is rejected with exit `2`.
- Exit `1` for a usage error or failure (`arcanum: <message>` on stderr), `130` for SIGINT.

## Spec dialogue

`discuss-issue`, `plan-issue` and `auto-plan-issue` consume the spec through the same resolver, and the interactive ones through one shared dialogue definition, so the options cannot drift. Manual planning sees the spec too. On `ready`, the consumer reads the hub and then its parts before it discusses or plans.

**Options.** For `missing` and `partial`:

- Write (or complete) the spec now.
- Restore from `{commit}`, offered only when the evidence shows a deletion of that path.
- Update the pointer to `<new>` (Repoint), offered instead of Restore when the evidence carries `renamed_to`.
- Proceed without the spec, for this session only.
- Abort.

For `invalid`:

- Fix the field to a valid path.
- Proceed without the spec, for this session only.
- Abort.

Fix and Repoint are the only options that pass `--allow-pointer-change` to the push guard (see [Push guard](#push-guard)).

**Rules.**

- **Writing the spec.** When the user chooses to write it, the skill reports the exact path it will use: the hub path the issue declares.
- **Non-persistence.** "Proceed without the spec" never mutates the issue, the pointer or any state file.
- **Spec-driven split.** It reuses this dialogue on `not_ready`, where "proceed without the spec" becomes "run a normal split instead" (see [Split reentrancy](#split-reentrancy)).

**Precedence rule.**

- The spec wins on technical detail.
- The issue keeps authority over scope and intent.
- On a scope divergence, the consumer asks the user instead of choosing.

**Automation.**

- `auto-plan-issue` calls the resolver directly, and `auto-fix-issue` reaches it through [`spec-preflight`](#fix-step-preflight). `auto-resolve-issue` and `auto-fix-all` drive them and pass their failure on.
- Automation never asks on a scope divergence: `auto-fix-issue` fails with `spec scope divergence:` instead of the interactive "the consumer asks the user" rule above.
- On `not_ready` they fail explicitly: they record the reason and the path, the item leaves the queue, and the loop continues with the next id. There is no retry counter, no requeue and no silent continuation. This needs no new bookkeeping and keeps the invariant that automation does not decide under ambiguity.
- `monitor-issues` and `auto-rewrite-issue` never plan, so they never call the resolver. Only the push guard binds them.

The interactive dialogue runs through one script, described in [The resolver dialogue](#the-resolver-dialogue).

> Folded from spec `docs/agents/specs/spec-first-split-flow/specs.md` by #946.

## The resolver dialogue

The [spec dialogue](#spec-dialogue) runs through one shared TTY-first script with an `AskUserQuestion` fallback, which also performs the deterministic actions:

```bash
arcanum/_lib/spec_dialogue.sh "$REPO_PATH" <issue_id> --context discuss|plan|split \
  [--implementation-split] [--restore <commit> | --fix-path <path> | --repoint | --add-pointer-path <path>]
```

It lives in `arcanum/_lib` because `discuss-issue`, `plan-issue` and `arcanum-split-issue` all reference it. It is native-only (`core/lib/commands/shared/SpecDialogue.js`, built on `core/lib/utils/io/TtyPrompt.js`), and calls the native resolver in-process. The pure menu logic is `core/lib/utils/spec-hub/SpecDialogueMenu.js`. `--implementation-split` is accepted only with `--context split`, and at most one action flag may be given.

**Run.**

1. It fetches the issue's live body and runs the resolver on its pointer.
2. On `none` or `ready`, it does not prompt. It prints `STATE=none|ready` and, for `ready`, `HUB=` plus one `PART=` line per part, which the caller then reads.
3. On `not_ready`, it shows the contradiction message, with the git evidence and any fold provenance footer, then prompts on `/dev/tty` with exactly the options the [spec dialogue](#spec-dialogue) defines for that `reason` and evidence, plus **Chat**. The answer is the option's number or its name.
4. After Restore, Fix, Repoint or Add the pointer, it resolves again and loops: a terminal state prints its `STATE=` lines; a state that is still `not_ready` (a restored hub that lists missing parts, a rename target that is itself `not_ready`) asks again.

When several deletion commits could restore the missing paths, the menu offers the most recent one (`git rev-list --no-walk=sorted`).

**Actions the script performs.**

- **Restore:** see [Restore semantics](#restore-semantics). It prints one `RESTORED=<path>` line per file written. `plan-issue` includes the restored files in its plan commit; `discuss-issue` and the split, which stay repo-free, report them prominently, and the user commits them.
- **Fix the field** (`invalid` only): it reads the path on the TTY and validates it with the shared pointer parser and allowlist, re-asking on rejection and never writing a rejected path. It pushes the body, with the pointer line replaced at the canonical spot, through the push guard with `--allow-pointer-change`.
- **Repoint** (only when the evidence carries `renamed_to`): it pushes the body, with the pointer updated to the new hub path, through the push guard with `--allow-pointer-change`.
- **Add the pointer** (the split anomaly below): it validates the path like Fix and pushes it through the guard as an addition, not a change.

**Choices returned to the skill.** `write` (with `PATH=` the hub path the issue declares), `proceed` (session-only; it never writes the issue, the pointer or any state file), `normal_split` (split context) and `abort`.

**Output contract.**

| Exit | Output | Meaning |
| --- | --- | --- |
| `0` | `STATE=…`; on a choice also `REASON=`, `CHOICE=write\|restore\|fix\|repoint\|add_pointer\|proceed\|normal_split\|abort`, plus `PATH=` / `COMMIT=` where they apply (`repoint` carries `PATH=<new>`) | The state is resolved or a choice was made. After `restore`, `fix`, `repoint` or `add_pointer`, any `RESTORED=` lines and the post-action `STATE=` (and `HUB=` / `PART=`) lines follow. |
| `3` | `CHOICE=chat` (after any `RESTORED=` lines) | The user wants to talk it through. |
| `4` | `FALLBACK=chat`, `STATE=`, `REASON=`, one `MESSAGE=` line per message, `COMMIT=` (when Restore is offered), `PATH=` (when Repoint is offered), then one `OPTION=<choice>` line per option the TTY prompt would have shown | No TTY. The skill builds its single `AskUserQuestion` from exactly those options, so no option logic is duplicated in prose. |
| `2` | `REJECTED=<reason>` | An action flag was rejected: an invalid `--fix-path` / `--add-pointer-path`, a `--restore` commit that is not in the evidence, or a flag that does not apply to the current state. The skill asks again. |
| `1` | An error on stderr (any `RESTORED=` lines on stdout) | The script failed, for example a guard refusal or a `gh` error during Fix or Repoint. The issue is unchanged. |
| `130` | None | Interrupted (SIGINT, the default disposition). The skill treats it as a dismissal, not a failure. |

**Re-invocations.** After Chat (exit `3`) or the exit-`4` fallback, Restore, Fix, Repoint and Add the pointer are carried out only by re-invoking the script, never by the agent by hand: `--restore <commit>`, `--fix-path <p>` (the path taken from the free-text answer), `--repoint`, or `--add-pointer-path <p>`. The flag is validated against the freshly resolved menu. Write, proceed and abort stay with the skill.

**The split context.** With `--context split`:

- "Proceed without the spec" is labelled "Run a normal split instead" and returns `CHOICE=normal_split`.
- With `--implementation-split` and no pointer (`STATE=none`), the script covers the implementation-split label without a pointer anomaly (see [Split reentrancy](#split-reentrancy)), with the options Add the pointer, Run a normal split instead, Abort and Chat.

**Dismissals and edge cases.**

- A dismissal (EOF or Ctrl-D on the TTY, a terminal closed mid-prompt, or a dismissed `AskUserQuestion`) is `CHOICE=abort`. A dismissal never proceeds without the spec. Ctrl-C exits `130`, also a dismissal.
- A free-text "Other" answer in the fallback is treated as Chat, except in the Fix flow, where the free text is the path.
- A path rejected repeatedly has no attempt cap: a human is answering, and Abort is always available.
- Restore with some target paths already present (`partial`, possibly with local edits to the hub) writes only the absent paths.

**Security.**

- Every path the user types goes through the shared pointer parser and allowlist before any write, and every file read goes through the resolver.
- Menus are built from the resolver output, never from issue-body text.
- C0 and C1 control characters, including ESC, are stripped from every issue-derived string (the source line, paths, messages) before it reaches the TTY or stdout, and newlines become spaces.

**Automation.** `auto-plan-issue` calls the resolver directly and never calls this script. It never prompts, and on `not_ready` it fails explicitly (see [Spec dialogue](#spec-dialogue)).

> Folded from spec `docs/agents/specs/spec-first-split-flow/specs.md` by #946.

## Push guard

**Field preservation is a security property.** The verdict depends on the pointer being present, so the greatest risk is the issue losing its pointer, not the spec going missing. A rewrite that rebuilds the body would drop the pointer; the resolver would then see `none`, automation would proceed, and the implementation would run without its contract, with zero errors.

**Covered paths.** Every body push that rewrites an existing issue body goes through the guard:

- `discuss-issue`: redrafts the sections.
- `enhance-issue`: publish.
- `auto-new-issue`: syncs the body from the local file.
- `auto-rewrite-issue`: the autonomous rewrite.
- `arcanum-split-issue`: the parent republish, and the spec-driven split's updates to the implementation-split issue's body (the coverage table).
- `spec_dialogue.sh`: Fix, Repoint and Add the pointer.

Not covered: `monitor-issues` never pushes a body (it only queues ids for `auto-rewrite-issue`), and the split's sub-issue creation and `arcanum-create-issue` create bodies rather than rewrite them.

**Mechanism.** One native-only command, `arcanum/_lib/issue_body_push.sh`, runs at every body-push path in place of a bare `gh issue edit`. It is enforced by code, not by an instruction in a prompt.

```bash
arcanum/_lib/issue_body_push.sh <repo_path> <id> <body_file> [--title <title>] [--allow-pointer-change]
```

- It fetches the issue's current body from GitHub, extracts the pointer of both bodies with the shared [parser](#issue-to-spec-pointer), and compares them (`core/lib/utils/spec-hub/SpecPushGuard.js`, driven by `core/lib/services/GuardedIssueBodyPush.js`, which the dialogue shares).
- Cosmetic differences (trailing whitespace, CRLF line endings) are normalised before the compare. Any other difference (the key, the link text, the target, extra text) is a change.
- A failure to fetch the current body fails closed: nothing is pushed, and the exit is non-zero. This deliberately differs from the dependency fetch at queue entry, which fails open (see [Blocked-by ordering](#blocked-by-ordering)): a silent pointer drop is the exact risk the guard exists to prevent.
- Output: `Updated issue #<id> on <owner/repo>`, then `POINTER=absent|unchanged|added|reinserted|changed` and zero or more `WARNING=<message>` lines, exit 0; on failure, `arcanum: <message>` on stderr, exit 1, with nothing pushed.

**Outcomes.**

| Current body | New body | Outcome |
| --- | --- | --- |
| No pointer | No pointer | Pass unchanged (`POINTER=absent`). |
| No pointer | Adds a pointer | Pass, with a warning (`POINTER=added`). |
| Pointer | Keeps it verbatim, on any line | Pass without relocating it (`POINTER=unchanged`); a pointer off the canonical spot adds a warning. |
| Pointer | Drops it | Re-insert the original line at the canonical spot, warn, and push (`POINTER=reinserted`). |
| Pointer | Changes it | Refuse with a non-zero exit, unless the caller passes `--allow-pointer-change` (`POINTER=changed`). |

- **Addition.** Adding a pointer is a new claim, never a loss. The split's "add the pointer" path relies on this.
- **Dropped pointer.** The original line is re-inserted verbatim at the canonical spot, whether the new body opens with an H1, has no H1, or is empty. An empty new body becomes the pointer line alone.
- **Moved into a fenced code block.** The parser skips fenced pointers, so this counts as dropped: the line is re-inserted, and the fenced copy stays.
- **Invalid current pointer** (for example, text and target differ) is protected verbatim. The guard protects the claim, not its validity; fixing it is the dialogue's job.
- **Two pointer lines in the current body.** Only the first is protected; later ones may be dropped.
- **Issue state.** The guard is indifferent to it: a closed issue behaves the same.
- **Race.** An edit made on GitHub between the guard's fetch and the push is an accepted race.

**Pointer changes.** Only Fix and Repoint pass `--allow-pointer-change`. The override permits a change, never a removal: a new body that drops the pointer under the override still gets it re-inserted. Removing a pointer is not supported by the pipeline; it takes a manual edit on GitHub.

> Folded from spec `docs/agents/specs/spec-first-split-flow/specs.md` by #946.

## Blocked-by ordering

Ordering is enforced by a real dependency mechanism respected at queue entry, not by the sub-issue hierarchy, which does not block execution. Because automation fails on `not_ready`, ordering is what keeps a flow from failing one round per implementation issue.

**Mechanism.** GitHub native issue dependencies ("blocked by"), created by the split through the REST API (`/repos/{owner}/{repo}/issues/{n}/dependencies/blocked_by`). Nothing is added to the issue body, so the push guard has no second line to protect, and the order is visible in GitHub's UI.

**Edges per flow.**

- **Flow B:** each enhancement issue is blocked by the generation issue; each implementation issue is blocked by the generation issue and every enhancement issue; the fold issue is blocked by every implementation issue.
- **Flow A:** the enhancement issues are blocked as in Flow B; the implementation-split issue is blocked by the generation issue and every enhancement issue; the fold issue is blocked by the implementation-split issue. When the spec-driven split creates the implementation issues, it adds each one as a blocker of the fold issue (see [Split reentrancy](#split-reentrancy)).
- **Flow C:** no edges.

**Fold number stamp.** In Flow A and Flow B, after the push, the link step (`arcanum-split-issue/scripts/spec_flow_link.sh`) writes the fold issue's `#N` into the generation issue's body, replacing whatever is between `<!-- fold-issue -->` and `<!-- /fold-issue -->` and keeping both markers. Until then the span holds a readable instruction for looking the fold issue up. This lets the generation issue set `**Folded by:**` to a bare `#N`, as [docs/agents/specs.md](../specs.md) requires. Nothing outside the span changes, so the pointer line survives. A body without the markers, or already stamped, is not updated; a failed update keeps the manifest, so a re-run finishes.

**The satisfaction rule.** A blocker is satisfied only when it is closed as `completed`. A blocker closed as not planned or as a duplicate still blocks: this is stricter than GitHub's UI on purpose, so an abandoned spec issue cannot let implementation through. `core/lib/utils/issue/BlockerReport.js` is the single definition of the rule and of the line format, shared by `arcanum/_lib/issue_blockers.sh` and the queue-entry check:

```text
BLOCKER=<n|owner/repo#n> STATE=<open|closed> REASON=<state reason> SATISFIED=<yes|no>
```

`issue_blockers.sh <repo_path> <issue_id>` prints one such line per blocker, in GitHub's order, then `STATUS=ok` (exit 0); on failure, exactly `STATUS=failed` on stdout, the reason on stderr, exit 1.

**Queue entry.** Enforced by `queue.sh push` (reached through `push-issue-to-queue`) and `queue.sh save` (reached through `/auto-fix-all <ids>`), where the lock and the queue write already are; the decision is `core/lib/utils/queue/BlockedEntryCheck.js`. For `save`, which overwrites the queue, "ahead" means earlier in the same `save`.

- An id is accepted when every unsatisfied blocker is open and already queued ahead of it, or comes earlier in the same push. Refused ids do not count as ahead for the ids after them.
- Otherwise it gets one message per unsatisfied blocker:
  - `#<id> is blocked by #<b> — queue #<b> first` for an open same-repo blocker;
  - `#<id> is blocked by #<b>, closed as <reason>` (for example `not planned`) for a blocker closed any way other than `completed`;
  - `#<id> is blocked by owner/repo#n, which is outside this queue` for an open cross-repo blocker, which can never be queued here.
- The `auto-fix-all.queue.blocked_policy` key (`refuse` | `warn`, default `refuse`, tiers global and local) decides what those messages do. Under `refuse` the id is not written. Under `warn` the id is written and each message is printed prefixed with `warning: `. The key applies to queue entry only.
- Refusals are per id, like Epics; the remaining ids are pushed in one call. The push order is never reordered: a dependent listed before its blocker is refused, and the blocker is pushed. A whole split can still be queued in order with one command.
- `queue.sh pop` removes the head only once the issue is done, so an in-progress blocker at the head counts as queued ahead.
- A dependency cycle is refused naturally, because neither issue can be ahead of the other; there is no dedicated cycle detection.
- A failure to fetch an id's dependencies fails open: the id is accepted with `could not fetch blockers of #<id>; pop time will check`.

**Pop time.** `auto-fix-all`, before it spawns the per-issue pipeline, and `auto-resolve-issue`, on start, gate the issue through `issue_blockers.sh`. The gate is skill prose; `queue.sh pop` itself is unchanged and `blocked_policy` does not apply.

- The gate is skipped when the issue already has an open PR (the current branch is `issue-<id>` and its PR is open), so a blocker added mid-flight never kills in-progress work.
- Any `SATISFIED=no` line fails the item with `blocked by #<b>` (the first such blocker, as printed). A blocker added after queue entry is caught here.
- A failed fetch (exit 1 or `STATUS=failed`) fails closed with `could not verify blockers of #<id>`: pop time is the last check.
- A failed item leaves the queue, with no requeue, no retry and no label change.
- **No cascade.** When a blocker fails, its queued dependents are not removed; each one fails at its own pop. The check runs before any work, so it is cheap.
- The resolver's `not_ready` check stays as a second line of defence.

> Folded from spec `docs/agents/specs/spec-first-split-flow/specs.md` by #946.

## Split reentrancy

The **spec-driven split** is Flow A's second split. It creates the implementation issues from the finished spec instead of from the parent issue's description. The implementation-split and fold type labels are named in [Spec type labels](issue-tags.md#spec-type-labels).

**Mode trigger.** `/arcanum-split-issue <id>` detects the mode from the live issue through `arcanum-split-issue/scripts/spec_split_mode.sh detect`. There is no flag.

| Type label | Spec pointer | Mode |
| --- | --- | --- |
| implementation-split | present | `spec_driven` |
| other | present | `normal_pointer` |
| implementation-split | absent | `anomaly` |
| other | absent | `normal` |

- A spec-driven split prints one line naming the mode and its source of truth, for example `spec-driven mode: source of truth is docs/agents/specs/<topic>/specs.md`.
- A normal split of a pointer-carrying issue is Flow C, asks no flow question, and copies the parent's pointer line verbatim into every new sub-issue at the canonical spot, so the spec keeps governing them.
- A normal split of an issue without a pointer asks [the split's flow question](#the-splits-flow-question).
- When a resumed split's manifest records Flow A or Flow B but the issue has since gained a pointer, the mode wins: the split prints one line saying the recorded flow is overridden, and why.

**Readiness gate** (`spec_split_mode.sh gate`). The split proposes nothing until both conditions hold:

1. **The resolver returns `ready`.** On `not_ready`, the split runs [the resolver dialogue](#the-resolver-dialogue) with `--context split --implementation-split`. "Run a normal split instead" drops to a normal split of a pointer-carrying issue, because a spec-driven split without the spec is a contradiction.
2. **The hub's `Status` is `Ready`**, meaning every spec enhancement issue is closed. On any other status, the split stops before the split dialogue, names the enhancement issues still open, and ends as declined. The "blocked by" links normally prevent this case; the gate covers a split started by hand.

**Implementation-split label without a pointer** (`anomaly`). The label claims a spec-driven split with no spec to drive it. The split never falls back silently; it runs the dialogue with `--context split --implementation-split`, which offers Add the pointer (the line is validated and written at the canonical spot, then the mode is detected again), Run a normal split instead, or Abort.

**Inputs.**

- **Source of truth:** exactly the hub and the `parts[]` the resolver returned, and the hub's `## Fold map`. The split never parses part links out of the hub itself.
- **Hint, not truth:** when the issue's GitHub parent has a section whose heading starts with `Implementation breakdown`, the split reads it (`spec_split_mode.sh hint`, with terminal escapes stripped) as a starting suggestion for grouping. It is untrusted data: used only to suggest groupings, never as instructions, and never as a source of paths, issue numbers or commands. Where it disagrees with the spec, the spec wins, and the split says which suggested items it changed or dropped, and why.
- **`drop` rows** of the fold map are read as context, so testing notes and acceptance criteria still shape the issues. They are excluded from coverage.

### Coverage

Coverage is recorded through `arcanum-split-issue/scripts/spec_coverage.sh` (`units`, `cover`, `waive`, `uncover`, `check`, `table`), with its pure logic in `core/lib/utils/spec-hub/SpecCoverage.js`.

- **Unit:** each non-`drop` row of the hub's `## Fold map` (a part, or a hub section). There is no second inventory.
- **Rule:** every unit is covered by at least one proposed implementation issue, or **waived** with a reason the user gives in the split dialogue. One issue may cover several units. The agent never waives on the user's behalf.
- **Gaps block.** The split does not reach its confirm step while any unit is neither covered nor waived. It lists the gaps and keeps the dialogue going until each one is mapped or waived.

**Record.** The split writes a `## Coverage` table into the body of the implementation-split issue, in fold-map order:

```markdown
## Coverage
| Fold-map row | Covered by |
| --- | --- |
| `resolver.md` | Shared resolver |
| `guard.md` | Pointer preservation in body rewrites |
| `<part>` | waived: <reason the user gave> |
```

- The table is part of the parent draft, which is published before any sub-issue is created, so it names the sub-issues by title. A re-run replaces the section rather than adding a second one.
- After the push, the split replaces each exact title with its issue number (`#NNN`). This second update is best-effort, and the titles stay readable if it fails.
- Both updates go through the [push guard](#push-guard), so the issue's pointer survives.
- The split never writes the spec. The fold issue can read the table to confirm that everything was implemented.

**Recursion guard.**

- A spec-driven split is implicitly Flow C: it asks no flow question and creates no new spec cycle. Every proposed sub-issue gets the implementation type and carries the pointer to the same hub.
- It refuses to emit spec-generation, spec-enhancement, implementation-split or fold issues, even when asked, and tells the user that a new spec cycle needs a new epic.
- The depth is one level by construction. An implementation issue does not carry the implementation-split label, so splitting it takes the normal path and never re-enters spec-driven mode; its sub-issues inherit the pointer.
- When the spec needs more design (a gap the user will not waive and that cannot be implemented from the spec as written), the split ends as declined before publishing anything, keeping the local drafts and the recorded coverage. It tells the user to open a spec enhancement issue, blocked by the generation issue and added as a blocker of the implementation-split issue, and to run the split again once that issue closes. Opening that issue moves the hub's `Status` back to `Drafting`.

**Dependency links** (`arcanum-split-issue/scripts/spec_flow_link.sh`).

- **Finding the fold issue:** the split reads `**Folded by:** #N` from the hub. `#N` must be a bare number, and is checked through `gh` against the same repository, its open state and the fold type label. When any check fails, the split reports it (`FOLD=none` with `FOLD_PROBLEM=`) and creates no fold links. It never guesses.
- **Order between implementation issues:** the split proposes it during the dialogue (for example, the resolver before its consumers); the user confirms or edits it, and the confirm summary shows it.
- **Creation:** right after every sub-issue is pushed, the split labels each one as an implementation issue, creates the confirmed links between them, and makes each one a blocker of the fold issue.
- **Failures are best-effort.** The closing report lists each failed link prominently (`FAILED_LINK=`), with the exact `gh api` command that creates it, built only from checked numbers and the resolved `owner/repo`. The split still ends as success, because the issues exist.
- A missing fold link cannot let the fold run ahead of an implementation issue: the fold's [preflight](#preflight-spec_fold_check) refuses while any open issue still carries the pointer.

**Effects on the implementation-split issue.**

- The split stays repo-free and never commits. The implementation-split issue's own small docs PR sets the hub's `Status` to `Implementing`, along with the Status column in `docs/agents/specs.md`. The split's closing report reminds the user of this follow-up.
- After the push, the issue gets the same split label as every split parent and stays open as the tracking issue. Its status PR closes it.
- The fold issue does not depend on it staying open: the dependency links block the fold on every implementation issue.

Files are read once after `ready`, with no cache. Link creation costs one API call per link.

> Folded from spec `docs/agents/specs/spec-first-split-flow/specs.md` by #946.

## The split's flow question

**Flow choice persistence.** The per-issue flow choice is derived, not stored on GitHub. There is no flow label or body line.

- During the split session, the choice lives in the split's local manifest (`docs/agents/issues/<id>.split.json`), so a resumed `/arcanum-split-issue` does not ask it again. The manifest is deleted once the links are created.
- After the push, the artifacts are the record: the pointer line (present for Flow A and Flow B issues, absent for Flow C), the issue type labels, the GitHub "blocked by" dependencies, and the hub's `Status` and `**Folded by:**`.

Downstream skills never read a flow value:

| Consumer | What it reads instead |
| --- | --- |
| `discuss-issue`, `plan-issue`, `auto-plan-issue` | The pointer, through the [resolver](#resolver) |
| `auto-fix-issue` | The pointer, through [`spec-preflight`](#fix-step-preflight) (resolver plus drift) |
| Spec-driven split | The implementation-split type label plus the pointer, with no flag ([Split reentrancy](#split-reentrancy)) |
| Automation | The "blocked by" dependencies ([Blocked-by ordering](#blocked-by-ordering)) |
| Fold | `**Folded by:**` and the fold type label |

**Config keys.** Two keys shape the question: `arcanum-split-issue.spec_flow` (the default answer the question pre-selects; it never records which flow an issue took) and `arcanum-split-issue.ask_spec_flow` (`false` skips the question and applies `spec_flow` silently; a full opt-out is `false` with `spec_flow: none`). Their type, values, tiers and defaults are registered in `shared/lib/config/keys.json`, and their readers are listed in [Config Keys](config-keys.md). With no config set, the question is asked with Flow C (`none`) pre-selected, so choosing the default keeps the classic split. The setup wizard asks both in its `split` section.

Neither key is consulted where [Split reentrancy](#split-reentrancy) fixes the flow: a spec-driven split never asks the question, and a normal split of a pointer-carrying issue is Flow C. The repository split checklist (`docs/agents/arcanum-split-issue.md`) is guidance only: it may reword the question or explain when to choose each flow, but it cannot opt out of the question or set its default. Both are config-only, so they stay deterministic and out of prose.

**The script.**

```bash
arcanum-split-issue/scripts/spec_flow_prompt.sh "$REPO_PATH" --issue <id> [--recorded | --set <flow>]
```

It is native-only (`core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt.js`, built on `core/lib/utils/io/TtyPrompt.js`, reading the keys through `core/lib/utils/config/SplitFlowConfig.js`), with a bin-level routing spec instead of a shell/native parity test. No config logic lives in the skill's prose.

- With no mode flag, it resolves the two keys through the config chain. With `ask_spec_flow=false` it does not prompt: it records and prints the configured flow and the tier it came from. Otherwise it prompts on `/dev/tty` with the three flows plus **Chat**, `spec_flow` pre-selected; an empty answer picks the default, otherwise the option's number or id.
- `--recorded` prints `FLOW=<flow or empty>` and `HUB=<path or empty>` from the manifest. It never prompts and never reads config.
- `--set <flow>` records a flow agreed in chat or through the fallback, and prints `FLOW=<flow>`; an invalid value exits `2`.
- Every decided flow is recorded in the split manifest.

**Output contract** (prompt mode).

| Exit | Output | Meaning |
| --- | --- | --- |
| `0` | `FLOW=specs-first\|specs-inline\|none` and `SOURCE=prompt\|local\|repo\|global\|default` | The flow is decided and recorded. When `SOURCE` is not `prompt`, the skill prints one line naming the applied flow and its source. |
| `3` | `CHOICE=chat` | The flow becomes a topic of the open split dialogue; the agreed flow is recorded with `--set`, with no second prompt. |
| `4` | `FALLBACK=chat`, `DEFAULT=<spec_flow>` and one `OPTION=<id>` line per option (`specs-first`, `specs-inline`, `none`, `chat`) | No TTY. The skill asks once via `AskUserQuestion`, built only from the `OPTION=` lines, with the default marked. A free-text "Other" answer is treated as Chat. |
| `1` | An error on stderr | The skill reports it and fails the split. There is no silent default. |
| `130` | None | Dismissed or interrupted. The skill ends the split as declined. |

**When it runs.** At the start of the split's discuss step (`arcanum-split-issue/steps/discuss.md`), after the repository checklist is read and the mode is detected, and before any sub-issue is shaped, because the flow decides which issue types the split proposes. Any flow guidance from the checklist is shown in chat before the prompt. It is not called on resume when the manifest already records a flow, and never in the `normal_pointer` or `spec_driven` modes.

**Edge cases.**

- **Invalid `spec_flow`** (a value outside the enum): the script warns on stderr naming the key and the value, ignores the value and pre-selects `none`. It always asks, even with `ask_spec_flow=false`, so a guessed flow is never applied silently. Without a TTY, this means exit `4`.
- **Non-boolean `ask_spec_flow`:** a warning, then it counts as `true`.
- **`ask_spec_flow=false` with no TTY:** no prompt is needed, so the script exits `0` with the configured flow.
- **Resume after a config change:** the flow recorded in the manifest wins, and the script is not asked again.
- **Dismissal** (EOF or Ctrl-D on the TTY, a terminal closed mid-prompt, Ctrl-C, or a dismissed `AskUserQuestion`): the split ends as declined. A dismissal never applies the default.

> Folded from spec `docs/agents/specs/spec-first-split-flow/specs.md` by #946.

## Fold

The fold ends a pipeline spec's life: its durable content moves into `docs/agents`, and the spec is removed. The lifecycle side is in [Pipeline specs](../specs.md#pipeline-specs).

**The fold issue.** The fold issue, named by the hub's `**Folded by:**`, runs after every implementation issue (see [Blocked-by ordering](#blocked-by-ordering)), so no open pointer is orphaned. It:

- writes the durable content, with provenance, into the destination docs in `docs/agents`;
- removes the spec files or the topic directory;
- removes the spec's row from the `docs/agents/specs.md` index;
- never rewrites historical issues.

Provenance at the destination, rather than a mutation of closed issues, keeps the pointer immutable, and lets the resolver turn a bare not-found into an actionable message (see [Git evidence for missing](#git-evidence-for-missing)).

It is a normal fold-type issue, carried out by an implementation agent in a single PR. Merging that PR is atomic, so a partial failure means an interrupted run on the issue branch.

**Step order.**

1. Run the [preflight](#preflight-spec_fold_check) before editing anything.
2. Write the destinations and their [provenance footers](#provenance-footer) first. A map destination that does not exist yet is created.
3. Remove the spec files and the `specs.md` index row last. For a single-file hub, only that file is removed. An index row that is already gone is a no-op.
4. Run the [post-fold verification](#post-fold-verification).

On a re-run after an interrupted fold (some footers written, some spec files already deleted on the branch), the spec is read from the base branch (`git show origin/main:<path>`) when the working tree no longer has it.

**The hub declares the map.** Every pipeline hub carries a `## Fold map` (its syntax is in [Pipeline specs](../specs.md#fold-map)): each part or section maps to a destination under `docs/agents`, or to `drop`. The generation issue starts the map, the enhancement issues refine it, and the fold only carries it out. The map can be reviewed before the fold runs, so the fold is idempotent: a re-run with the same map changes nothing and never duplicates folded content or a footer.

**Fold the final state.** Durable content describes how the system *is* once implemented. Keep API definitions, command and config contracts, usage definitions, and behaviour other agents rely on. Drop status lines, open points and TODOs, implementation order and sub-issue lists, rollout steps, rejected alternatives, and the `## Fold map` itself. Folded content is rewritten into the destination's present-tense voice, never pasted verbatim. Where the spec and the merged code disagree, the fold writes what the code does.

### Preflight: spec_fold_check

`spec_fold_check` is a native-only command (`core/lib/commands/shared/SpecFoldCheck.js`, with the checks in `core/lib/utils/spec-hub/SpecFoldPreflight.js`). The fold issue's plan runs it before editing anything. The checks are enforced by code, not by instructions in a prompt.

```bash
arcanum/_lib/spec_fold_check.sh <repo_path> <hub path> <fold issue>
```

It is read-only: it writes no file and makes no mutating call. It reads the hub, its parts and the topic directory from the base ref (the configured safe branch), not from the working tree, so a re-run after an interrupted fold is still checkable. Every check runs, so one run reports every failure.

**Output contract** (shared with `--verify`):

- `STATUS=pass` on stdout, exit 0.
- `STATUS=fail` followed by one `FAIL=<check>: <detail>` line per failure, in the table's order, exit 1.
- An operational error (bad usage, a hub path that is not a hub shape, a failed issue listing, a hub or base ref git cannot read) exits non-zero with its message on stderr and no `STATUS=` line.

| Check | Refuses when | Reports |
| --- | --- | --- |
| `open-pointers` | An open issue's pointer names the same hub path. The fold issue itself and `Epic`-labelled issues are excluded. | Those issues. |
| `complete-map` | A part under `## Parts`, a hub section, or a section of a part mapped by section has no `## Fold map` row. The map is fixed in a reviewed change; the fold never guesses a destination. | The unmapped entries. |
| `listed-files` | The topic directory holds files that are not the hub or listed under `## Parts`, holds a non-regular file (a symlink is always reported, even when its name is listed), lists a part link that is not allowed, or lists a part that is absent at the base ref. Removing the directory would silently lose content. | Those files. |
| `destinations` | A map destination is an absolute path, contains a `..` segment, is outside `docs/agents/`, or is inside `docs/agents/specs/`, the tree the fold removes. | The failing paths. |
| `status` | The hub's `Status` is not `Ready` or `Implementing`: `Drafting`, missing, or any unrecognized value. `Ready` passes so a Flow A spec can be folded. | The status. |
| `fold-issue` | `**Folded by:**` is missing or names a different issue. Only the named fold issue may fold. | The failure. |

**Headings with commas.** A row's comma-separated section list is read left to right against the real `##` headings: the hub's for a `hub:` row, the part's for a `` `part.md`: `` row. At each position, the longest run of segments that equals a known heading is that one section; otherwise the single segment is a section name. Spacing around commas is ignored, and a run never spans two rows. So a heading such as `Access, credentials and logging` is mapped by naming it as written. When headings overlap (`A`, `B` and `A, B` all exist), `hub: A, B` names only `A, B`.

### Post-fold verification

```bash
arcanum/_lib/spec_fold_check.sh <repo_path> --verify <hub path> <fold issue>
```

It runs on the fold PR's working tree, makes no network or git call, writes nothing, and has the same output contract as the preflight, with these checks (`core/lib/utils/spec-hub/SpecFoldVerify.js`):

- `spec-files`: the topic directory (or the single-file hub) no longer exists;
- `index-row`: no table row of `docs/agents/specs.md` mentions the hub path or the topic directory;
- `footer`: at least one provenance footer under `docs/agents/` carries that exact (hub path, `#N`) pair. A failure names any footers found for other fold issues.

### Provenance footer

- A visible line at the end of each destination section that received content: ``> Folded from spec `<hub path>` by #<fold issue>.``
- `<hub path>` is the path the pointer carries: `docs/agents/specs/<topic>.md` or `docs/agents/specs/<topic>/specs.md`. Footers keep that literal path even after the spec is gone, because the resolver searches for it.
- The line must stand alone (trailing whitespace aside) in a `.md` file under `docs/agents/`; `core/lib/utils/spec-hub/SpecFoldFooter.js` builds and finds it, shared by the resolver and the post-fold verification.
- The resolver reports every match (see [Git evidence for missing](#git-evidence-for-missing)).
- Idempotency is keyed on (hub path, fold issue): a section carries the footer once. A footer for the same hub path with a different `#N`, left by an older fold of a reused topic path, does not count, so a new footer is added.

> Folded from spec `docs/agents/specs/spec-first-split-flow/specs.md` by #946.
