# Issue: Spec-first split flow: "blocked by" ordering at queue entry and pop

## Description

Part of #945, the implementation split of the spec-first split flow (epic #938). Source of truth for technical detail: [`ordering.md`](https://github.com/darthjee/arcanum/blob/main/docs/agents/specs/spec-first-split-flow/ordering.md); test matrix: [`testing.md#queue-entry-and-pop`](https://github.com/darthjee/arcanum/blob/main/docs/agents/specs/spec-first-split-flow/testing.md#queue-entry-and-pop); acceptance criteria #1 and #2 of [`acceptance.md`](https://github.com/darthjee/arcanum/blob/main/docs/agents/specs/spec-first-split-flow/acceptance.md#acceptance-criteria). Issue: #966.

`ordering.md` currently fixes refusal at entry and names only `push-issue-to-queue`. This issue amends it in the same PR (see *Enhancement decisions*).

## Problem

GitHub's native "blocked by" dependencies exist and are the mechanism `ordering.md` chose to enforce issue ordering, but nothing in Arcanum reads them. Today the queue accepts any id that is not an Epic: `push-issue-to-queue/SKILL.md` checks only `has-label … Epic` and then appends everything in a single `queue.sh push` call, and `AutoFixAllQueue#push` appends without inspecting dependencies at all. At the other end, `auto-fix-all` pops the head only after the per-issue pipeline reaches a terminal outcome, and `auto-resolve-issue` starts immediately when invoked directly — neither verifies that the issue's blockers are satisfied.

The consequence is the failure mode `acceptance.md` names as the highest risk: a flow whose implementation issues run before the spec or generation issue is done. Automation then burns one round per issue, because `auto-plan-issue` fails on `not_ready` and the queue has to be reordered by hand.

### Current behaviour (reference)

| Location | Behaviour today |
| --- | --- |
| [`push-issue-to-queue/SKILL.md`](https://github.com/darthjee/arcanum/blob/main/push-issue-to-queue/SKILL.md) | Parses ids, drops ones where `auto-fix-all/scripts/github.sh has-label … Epic` exits 0, then runs one `queue.sh push` with the remainder. No dependency check. A non-zero `has-label` exit is treated as "not an Epic" so a label-fetch failure never blocks the push. |
| [`auto-fix-all/scripts/queue.sh`](https://github.com/darthjee/arcanum/blob/main/auto-fix-all/scripts/queue.sh) | Per-subcommand `engine_dispatch` router; `push` and `pop` run with `--needs=global-config,gitconfig,gh HOME`. No dependency awareness. |
| [`auto-fix-all/scripts/queue_push_shell.sh`](https://github.com/darthjee/arcanum/blob/main/auto-fix-all/scripts/queue_push_shell.sh) | Acquires the lock, appends `{id: …}` entries via `jq`, releases, prints `Pushed: <ids>`, then `_mark_enqueued`. Accepts every id given to it. |
| [`auto-fix-all/scripts/queue_pop_shell.sh`](https://github.com/darthjee/arcanum/blob/main/auto-fix-all/scripts/queue_pop_shell.sh) | Lock-guarded `jq '.[1:]'`; drops the head unconditionally. |
| [`auto-fix-all/scripts/queue_common.sh`](https://github.com/darthjee/arcanum/blob/main/auto-fix-all/scripts/queue_common.sh) | `_read_queue` and `_mark_enqueued` (adds `enqueued`, removes `ready_for_work`/`created`, each best-effort with a stderr warning). |
| [`core/lib/commands/auto-fix-all/AutoFixAllQueue.js`](https://github.com/darthjee/arcanum/blob/main/core/lib/commands/auto-fix-all/AutoFixAllQueue.js) | Native `push` locks, reads, writes `[...queue, ...ids.map(id => ({ id }))]`, prints `Pushed: …`, then `IssueTagger#markEnqueued`. `pop` writes `queue.slice(1)`. Neither inspects dependencies. |
| [`auto-fix-all/SKILL.md`](https://github.com/darthjee/arcanum/blob/main/auto-fix-all/SKILL.md) | Step 2 blocks on `queue.sh wait-next`, checks `has-label … Epic` before spawning, pops on `OUTCOME=merged`. Step 3 has a `spec-blocked` outcome that pops and continues silently. |
| [`auto-resolve-issue/steps/process_one_issue.md`](https://github.com/darthjee/arcanum/blob/main/auto-resolve-issue/steps/process_one_issue.md) | Starts at branch bootstrap with no pre-flight beyond the spec resolver; reports `OUTCOME=spec-blocked REASON="<FINISH_SUMMARY>"` when the plan step rejects the spec. |
| [`arcanum/_lib/migration-status.json`](https://github.com/darthjee/arcanum/blob/main/arcanum/_lib/migration-status.json) | `auto-fix-all-queue-push` and `auto-fix-all-queue-pop` are both `docker`. |

## Expected Behavior

- A push of an issue with an unsatisfied blocker leaves the queue unchanged for that id and prints the refusal naming the blocker.
- A push of a dependent whose blocker comes earlier in the same call is accepted for both ids, in the given order.
- A push that mixes accepted and refused ids stores exactly the accepted ones, prints one line per refusal, and exits 0.
- With `blocked_policy=warn`, the same push stores every id and prints the refusals as warnings.
- A blocker closed as not planned or as a duplicate still refuses at entry and still fails at pop.
- A cross-repo open blocker refuses the id with the `outside this queue` message; at pop it fails like any open blocker.
- A dependency cycle refuses both ids at entry, each message naming the other.
- A dependency fetch failure accepts the id at entry with `could not fetch blockers of #<id>; pop time will check`, and fails the item at pop with `could not verify blockers of #<id>`.
- An issue pulled from the queue with an unsatisfied blocker leaves the queue and is reported as failed, without requeue.
- No implementation edge is created by this change: no `POST` to `dependencies/blocked_by` originates from the queue or from this command.
- `/auto-fix-all <ids>` (`queue.sh save`) applies the same entry check and policy as `push`, with "ahead" meaning earlier in the same `save`.
- The pop-time gate is skipped for an issue that already has an open PR (a `pending` wakeup or a retry), so a blocker added mid-flight never kills in-progress work.

## Solution

One new shared native command that reads dependencies, and one policy key consumed by queue entry.

```text
arcanum/_lib/issue_blockers.sh <repo_path> <id>     # → core/bin/arcanum issue-blockers <repo_path> <id>
```

Output contract, one line per blocker, terminated by a status line:

```text
BLOCKER=<id> STATE=<open|closed> REASON=<completed|not_planned|duplicate|reopened> SATISFIED=<yes|no>
STATUS=ok
```

or

```text
STATUS=failed
```

### Semantics

1. The command resolves the repo from `repo_path`, then calls `GET /repos/{owner}/{repo}/issues/{n}/dependencies/blocked_by` and formats the array it returns. Blockers are reported in the order GitHub returns them.
2. `STATE` and `REASON` are derived from the blocker's own `state` and `state_reason`. Only `closed` + `completed` is satisfied, and the command itself prints that verdict as `SATISFIED=yes|no` so callers (skill prose included) never re-derive the rule; `STATE`/`REASON` are still printed so messages can name the close reason.
3. `STATUS=failed` is emitted, with exit code 1, whenever the dependency fetch itself fails — missing repo ref, no GitHub token, HTTP error. It never reports "no blockers" for an unknown state.
4. A cross-repo blocker is reported as `BLOCKER=owner/repo#n`, carrying its own `STATE`, instead of a bare number.
5. The command is read-only. It creates no edges; it never mutates the issue, its labels or the queue.
6. It is registered as its own entrypoint: native implementation under `core/lib/`, a `<name>_shell.sh` shim alongside, and a new key in `arcanum/_lib/migration-status.json`. The queue entry check (native push, and the shell push via the shim) and the pop-time gate in both coordinators call the same command, so the satisfiability rule has exactly one definition. `arcanum-split-issue` will consume it when edge creation lands; it is not a caller in this issue.

### Queue entry

Queue entry covers both `queue.sh push` (via `push-issue-to-queue`) and `queue.sh save` (via `/auto-fix-all <ids>`); for `save`, which overwrites the queue, "ahead" means earlier in the same `save`.

`push-issue-to-queue/SKILL.md` keeps its current shape — Epic filter first, then a single `queue.sh push` — and `AutoFixAllQueue#push` / `queue_push_shell.sh` gain the dependency check, because that is where the lock and the queue write already live.

For each id, in the order given:

1. Fetch blockers with the shared command. On `STATUS=failed`, fail open: accept the id and print `could not fetch blockers of #<id>; pop time will check`.
2. A blocker counts as satisfied only when it is `closed` with reason `completed`. A blocker closed as not planned or as a duplicate still blocks, per `ordering.md`.
3. An open blocker is "ahead" when it is already queued, or appears earlier in the same push. An in-progress blocker counts as ahead, because `pop` removes the head only once the issue is done.
4. A cross-repo blocker cannot be queued here: while it is open the id is refused with `#<id> is blocked by owner/repo#n, which is outside this queue`.
5. A dependency cycle needs no detection: neither side can be ahead of the other, so both are refused and the message names the blocker.
6. The push order is never reordered. A dependent listed before its blocker is refused; the blocker is still pushed.

### The policy key

`auto-fix-all.queue.blocked_policy` = `refuse` | `warn`, default `refuse`, declared in the config registry.

- `refuse` — the id is not added to the queue. The message is `#<id> is blocked by #<b> — queue #<b> first`, or `#<id> is blocked by #<b>, closed as <reason>` for a blocker closed as not planned or duplicate.
- `warn` — the id is added to the queue and the same message is printed as a warning. This mode exists for operators who want to queue a whole split in one command and let `pop` be the only gate.
- In both modes, the run continues with the remaining ids and exits 0. Refusal is per id, like Epics. Exit 1 stays reserved for a genuine push failure — no ids, lock acquisition failure.
- `warn` does **not** relax `pop`. The policy key is entry-only.

### Pop time

Unchanged by the key, and stricter than entry:

1. `auto-fix-all` at pop and `auto-resolve-issue` on start apply the same `completed`-only rule. Any unsatisfied blocker — open, or closed for another reason, including one added after the id was queued — fails the item explicitly with `blocked by #<b>`.
2. The item leaves the queue with no requeue and no retry, and with no cascade: dependents are not removed and fail at their own pop.
3. A fetch failure at pop fails closed: `could not verify blockers of #<id>`, item leaves the queue.
4. `auto-resolve-issue` invoked directly on an issue with an open blocker fails on start with the same message, before the architect is spawned.
5. The gate runs only on a fresh start: it is skipped when the issue already has an open PR.

### Design decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Where the entry check lives | In the native push path (`AutoFixAllQueue#push` + `queue_push_shell.sh`), called by `queue.sh push` | The check must run inside the same lock as the queue write; keeping it in the skill prose would race `pop` and would duplicate across every caller |
| Reader location | One new shared native command in `core/lib/` with a `_shell.sh` shim and a `migration-status.json` entry | The split and the queue must share one definition of "satisfied"; two implementations would drift |
| Output contract | `BLOCKER=… STATE=… REASON=…` lines plus a terminal `STATUS=ok\|failed` | Shell-friendly, greppable, and makes fetch failure distinguishable from "no blockers" without exit-code archaeology |
| Configurability | `auto-fix-all.queue.blocked_policy`, default `refuse` | Keeps the spec's strict default while allowing a whole split to be queued in one command |
| Refusal signalling | Per id, printed, exit 0; exit 1 only on push failure | Matches how Epics are already refused, and keeps a batch push usable |
| Pop check | Fixed, fail-closed, not governed by the key | Pop is the last gate and the queue must know the item died; a `warn` at pop would run work on a blocked issue |
| Dependency edges from the split | Out of scope here | Deferred; this issue reads and enforces, it does not create |

#### Edge cases (pinned)

- Blockers are evaluated per id, in push order; ids already queued keep today's behaviour.
- A blocker queued behind its dependent does not count as ahead; the dependent is refused at entry, and if it was queued first it fails at its own pop.
- `warn` mode never suppresses the message — it changes the queue write, not the output.
- Fetch failure at entry is fail-open in both modes; the pop check is the compensating control.
- The reader reports closed blockers too, so `pop` can distinguish `completed` from `not_planned`.

### Enhancement decisions

| Topic | Decision |
| --- | --- |
| Scope | In: the `issue-blockers` reader, the entry check (`push` **and** `save`), the pop-time gate, the `blocked_policy` key, and the `ordering.md` amendment (resolving the open point above — same PR). The amendment records the key and its default, that `pop` is outside the key's scope, that `save` is an entry path, and that the pop gate applies only on a fresh start (skipped when the issue has an open PR). Out: creating edges, and `arcanum-split-issue` consuming the reader. |
| Alternatives | The entry check runs in the native push path (inside the lock), not in skill prose. The pop gate runs in the coordinators, not in `process_one_issue.md` and not in `queue.sh pop`: running it there would cost an agent spawn per blocked item and need a token in the pop path. |
| Entry via `save` | `queue.sh save` (used by `/auto-fix-all <ids>`) is also a queue entry path and applies the same check and policy. Because `save` overwrites the queue, "ahead" means "earlier in the same `save`". Otherwise `/auto-fix-all <ids>` would be a bypass. |
| `warn` + cycle / out-of-order | `warn` stores every id in the given order and prints the same messages as warnings. The pop gate then fails the dependent (and both sides of a cycle) when each one is reached. |
| Lock and network | Blockers for every id are fetched **before** the queue lock is taken. Under the lock only the "is it ahead?" computation and the write happen. The lock is never held across GitHub calls. |
| Shell/native parity | `queue_push_shell.sh` and `queue_save_shell.sh` call `arcanum/_lib/issue_blockers.sh` and apply the "ahead" logic in bash using `SATISFIED=`. Native push/save use an injected `IssueBlockers` collaborator. The existing shell-vs-native parity tests cover both, using the same `fakeGhBin` fixtures. |
| Pop gate behaviour | `auto-fix-all`: print `Failed #<id>: blocked by #<b>` (or `could not verify blockers of #<id>`), `queue.sh pop`, continue. No question is asked and no label changes, mirroring `spec-blocked`. The Step 4 summary lists it as `failed (blocked by #<b>)`. `auto-resolve-issue`: print the same message and end with a `failed` closing report. No label change and no spawn. |
| Gate on re-entry | The gate runs only on a fresh start. It is skipped when the issue already has an open PR (a `pending` wakeup or a `blocked` retry), so a blocker added mid-flight cannot kill in-progress work. Before any PR exists, re-running the gate is harmless. |
| Entrypoint | Native-only `issue-blockers`: `core/lib/commands/shared/IssueBlockers.js`, shim `arcanum/_lib/issue_blockers.sh` dispatched with `--native-only` and `--needs=global-config,gh` (+`HOME`), and `"issue-blockers": "docker"` in `migration-status.json`, like the analogous read `github-has-label`. A bin-level routing spec covers every `engine.mode`. `push`/`save` already carry `--needs=…gh`; `pop` is unchanged and still has no token. |
| Config key | `auto-fix-all.queue.blocked_policy` in `shared/lib/config/keys.json`: enum `refuse`/`warn`, default `refuse`, tiers `global`/`local` (same as `finish_on_empty_queue`). |
| Migration | None needed: the new key has a default, and no file shape changes. |
| Script-driven interaction / root folder | Not applicable: there are no prompts and no new root-level folder. |
| Testing additions | `issue-blockers` routing spec (all engine modes); `SATISFIED` derivation for each state/reason combination; `save` entry-check specs; a spec proving the lock is not held during the fetch; coordinator gate prose: fresh start blocked → pop without spawn; re-entry with an open PR → gate skipped. |

### Implementation notes

- `AutoFixAllQueue` already owns the lock → read → write → release transaction and delegates I/O to `QueueStore` and label mutation to `IssueTagger`. The dependency check should be injected as a new collaborator (a client wrapping the shared command), not inlined, so the specs can serve fixtures through `fakeGhBin`.
- `queue_push_shell.sh` must reach the same native command rather than re-implementing the rule in bash; the shell path stays a thin dispatch, per the script-preference guidance.
- The refusal message for a blocker closed as not planned or duplicate needs the reason, which is why `REASON=` is part of the contract.
- The `Pushed: <ids>` line must reflect only the ids actually written, so `warn` and `refuse` produce different output for the same input.
- `_mark_enqueued` must run only for ids that were actually queued, otherwise a refused issue gets the `enqueued` tag and loses `ready_for_work`/`created` while sitting outside the queue.
- The pop-time gate is a step in **both** coordinators, right after their existing Epic check and before the `Agent(architect, …)` spawn: `auto-fix-all/SKILL.md` Step 2 and `auto-resolve-issue/SKILL.md` Step 3. Both call `arcanum/_lib/issue_blockers.sh`; the rule lives only in the core command. `process_one_issue.md` is not touched and no new `OUTCOME` is needed, because the gate runs before any agent is spawned.
- `migration-status.json` gains one key; the shim and the native command must be added together or `engine_dispatch` will route to a missing entrypoint.

### Testing

- **`blockers` command spec** — satisfied/open/not-planned blockers; cross-repo formatting; `STATUS=failed` on a missing token or HTTP error; read-only assertion that no `POST` to `dependencies/blocked_by` is issued.
- **`push-issue-to-queue` specs** — accepted dependent whose blocker is earlier in the same push; refusal when the blocker is not queued; refusal for a blocker closed as not planned; refusal for a cross-repo blocker; cycle refusal; ordering inversion without reordering; `blocked_policy=warn` storing the id; fetch failure accepting with the warning.
- **`autoFixAllQueue*` specs** — pop failing on an open blocker, on a blocker reopened after entry, and on a blocker added after entry; no cascade removal; fail-closed on fetch failure; `auto-resolve-issue` failing on start; `_mark_enqueued` not applied to refused ids.
- **Golden test for Flow C** — with no dependencies present, the queue writes and output are byte-identical to the pre-change fixture; the only new `gh` traffic is one `GET …/dependencies/blocked_by` per pushed id, and there is no `POST` to `dependencies/blocked_by`.

## Benefits

- A split flow's implementation issues can no longer run before their spec or generation issue is done, closing the highest-risk failure mode in `acceptance.md`.
- Automation stops burning one `not_ready` round per issue and needs no manual queue reordering.
- One shared definition of "satisfied blocker" (`issue-blockers`) serves queue entry and the pop-time gate, and later the split.
