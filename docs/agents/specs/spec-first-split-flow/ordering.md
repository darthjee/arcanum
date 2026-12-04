# "Blocked by" Ordering

Hub: [specs.md](specs.md)

**Rationale:** ordering is enforced by a real dependency mechanism respected at queue entry, not by sub-issue hierarchy, which does not block execution. Because automation fails on `not_ready` (see [dialogue.md](dialogue.md)), ordering is what keeps a flow from failing one round per implementation issue.

## Mechanism

- GitHub native issue dependencies ("blocked by"), created by the split through the REST API (`/repos/{owner}/{repo}/issues/{n}/dependencies/blocked_by`).
- Nothing is added to the issue body, so the push guard has no second line to protect (see [guard.md](guard.md)). The order is also visible in GitHub's UI.

## Edges per flow

**Flow B:**

- Each enhancement issue is blocked by the generation issue.
- Each implementation issue is blocked by the generation issue and every enhancement issue.
- The fold issue is blocked by every implementation issue.

**Flow A:**

- The enhancement issues are blocked as in Flow B.
- The implementation-split issue is blocked by the generation issue and every enhancement issue.
- The fold issue is blocked by the implementation-split issue.
- When the reentrant split creates the implementation issues, it adds each one as a blocker of the fold issue. Its links, including the confirmed order between implementation issues, are defined in [reentrancy.md](reentrancy.md).

**Flow C:** no edges, as today.

## Queue entry

Queue entry is enforced by `queue.sh push` (reached through `push-issue-to-queue`) and by `queue.sh save` (reached through `/auto-fix-all <ids>`); both are entry paths. The skill keeps its Epic filter and a single queue call; the check lives where the lock and the queue write already are. For `save`, which overwrites the queue, "ahead" means earlier in the same `save`.

The `auto-fix-all.queue.blocked_policy` key (`refuse` | `warn`, default `refuse`, tiers global and local) chooses what an unsatisfied blocker does at entry:

- `refuse`: the id is not written, with the messages below.
- `warn`: the id is written, and the same messages are printed prefixed with `warning: `.

The key applies to queue entry only. The start gate (see [Pop time](#pop-time)) is not configurable and always fails closed.

The rule:

- A blocker is satisfied only when it is closed as `completed`.
- An issue is accepted when every *open* blocker is already queued ahead of it, or comes earlier in the same push.
- Otherwise the id is refused (under `refuse`) with `#<id> is blocked by #<b> — queue #<b> first`, the same way Epics are refused.
- A blocker closed as not planned or as a duplicate still blocks. The id is refused with `#<id> is blocked by #<b>, closed as not planned`.
- **Rationale:** this is stricter than GitHub's UI on purpose. An abandoned spec issue must not let implementation through.
- A whole split can still be queued in order with one command.

### Queue order

- `queue.sh pop` removes the head only once the issue is done, so the issue `auto-fix-all` is working on stays at the head of the queue file. An in-progress blocker therefore counts as queued ahead.
- Refusals are per id, like Epics. The remaining ids are pushed in one call.
- The push order is never reordered automatically: a dependent listed before its blocker is refused, and the blocker is pushed.
- A blocker queued behind its dependent does not count as ahead. The dependent is refused at entry; a dependent that was queued first fails at its own pop.

### Cross-repo blockers and cycles

- A cross-repo blocker (`owner/repo#n`) cannot be queued here. While it is open, the id is refused with `#<id> is blocked by owner/repo#n, which is outside this queue`. Pop time treats it like any open blocker.
- A dependency cycle is refused naturally at entry, because neither issue can be ahead of the other. There is no dedicated cycle detection; the message names the blocker.

## Pop time

This applies to `auto-fix-all` before it spawns the per-issue pipeline and to `auto-resolve-issue` on start. `queue.sh pop` itself is outside `auto-fix-all.queue.blocked_policy` and is not changed: the gate is skill prose that calls `arcanum/_lib/issue_blockers.sh`.

- **Open-PR skip:** the gate is skipped when the issue already has an open PR (a `pending` wakeup or a retry), so a blocker added mid-flight never kills in-progress work.

- The same `completed`-only rule applies: a blocker that is open, or closed any other way, is unsatisfied.
- If any blocker is unsatisfied (for example, the spec issue's PR was closed without merging, or the blocker was reopened), the item fails explicitly with `blocked by #<b>`. It leaves the queue, with no requeue and no retry.
- A blocker added after queue entry is caught here.
- **No cascade.** When a blocker fails, its queued dependents are not removed. Each one fails at its own pop with `blocked by #<b>`. The check runs before any work, so it is cheap.
- The resolver's `not_ready` check stays as a second line of defence.

## Fetch failure

A failure to fetch dependencies is handled differently at each point.

- **At queue entry** it fails open, like a label-fetch failure. The id is accepted with the warning `could not fetch blockers of #<id>; pop time will check`.
- **At pop time** it **fails closed**: the item fails with `could not verify blockers of #<id>` and leaves the queue, with no requeue and no retry.
- **Rationale:** pop time is the last check.
