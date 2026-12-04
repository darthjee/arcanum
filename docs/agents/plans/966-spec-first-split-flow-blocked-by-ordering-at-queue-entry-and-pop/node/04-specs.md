# Specs

- `IssueBlockers` command spec through `fakeGhBin`/fetch stubs: satisfied, open, not_planned, duplicate, reopened, null reason; cross-repo formatting; `STATUS=failed` on missing token and on HTTP error; no `POST` issued.
- `core/spec/bin/issueBlockersEngineDispatch_spec.js`: routing in every `engine.mode` (copy of `specResolveEngineDispatch_spec.js`).
- `AutoFixAllQueuePush_spec.js` / `AutoFixAllQueueSave_spec.js`: blocker earlier in the same call is accepted; blocker not queued is refused; blocker already queued is accepted; not_planned blocker is refused; cross-repo is refused; cycle refuses both; ordering inversion (dependent before blocker) refuses the dependent and pushes the blocker; `warn` stores everything and prints with the `warning: ` prefix; fetch failure accepts with the warning; `markEnqueued` only for written ids; fetch happens before `lock.acquire` (assert call order).
- `core/spec/bin/autoFixAllQueueParity` push/save cases: shell vs native byte-identical for the above fixtures, plus a Flow C case with no blockers, where the queue file and output are identical to today's.
- Update `KeyRegistryDefaults_spec.js` / `ShellConfigKeyScan_spec.js` if they enumerate keys.

## Files to Change
- `core/spec/lib/commands/shared/IssueBlockers_spec.js` — new.
- `core/spec/bin/issueBlockersEngineDispatch_spec.js` — new.
- `core/spec/lib/commands/auto-fix-all/AutoFixAllQueuePush_spec.js`, `AutoFixAllQueueSave_spec.js` — new cases.
- `core/spec/bin/autoFixAllQueueParity/*` — new push/save parity cases.
- `core/spec/lib/utils/config/*` — key enumeration, if needed.
