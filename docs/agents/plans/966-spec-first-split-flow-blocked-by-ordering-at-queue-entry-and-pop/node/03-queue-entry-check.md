# Entry check in AutoFixAllQueue push/save

Inject a new collaborator into `AutoFixAllQueue`: `blockerReaderFactory(bundle)`, returning an object with `read(id)`, which yields `{ ok: true, blockers: [...] } | { ok: false }` built on `IssueClient#getBlockedBy` + `BlockerReport.fromApi`. Also inject a `policyReader`, which yields `'refuse' | 'warn'` from the config chain (default `refuse`).

- `push(...ids)`: fetch every id's blockers **before** `lock.acquire`. Under the lock, read the queue, then walk ids in order, keeping `ahead = Set(queue ids)`. Same-repo open blockers in `ahead` are fine; everything else unsatisfied is a violation (messages exactly as in plan.md). Under `refuse`, drop violating ids; under `warn`, keep them and prefix `warning: `. Add every *accepted* id to `ahead` (refused ids are not added, so dependents of a refused id are also refused under `refuse`). Write only the accepted ids. Print the messages, then `Pushed: <accepted>`, then `markEnqueued(accepted)`.
- `save(...ids)`: same logic, but `ahead` starts empty (save overwrites); print `Queue saved: <accepted>`.
- Fetch failure: print `could not fetch blockers of #<id>; pop time will check` and accept the id.
- Output must be byte-identical to the shell implementation (scripter). Agree on exact ordering: per id, messages in blocker order; all messages before the final summary line.

## Files to Change
- `core/lib/commands/auto-fix-all/AutoFixAllQueue.js` — collaborators and entry check in `push`/`save`.
