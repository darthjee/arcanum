# Extract an in-process guarded body push

Fix, Repoint and Add the pointer must push through the push guard in-process, without shelling out to `issue_body_push.sh`.

- Extract the fetch-guard-PATCH core of `IssueBodyPush#run` into a reusable service, for example `core/lib/services/GuardedIssueBodyPush.js`, with `push(repoPath, id, newBody, { allowChange, title })`. It returns `{ repo, status, warnings }` and throws on a refusal, fetch or PATCH failure.
- `IssueBodyPush` keeps its CLI parsing and output format, and delegates to the service. Its existing spec must pass unchanged.
- The service builds the new body by placing the pointer line with `SpecHubPointer.insert` on a body where the old pointer line was removed (Fix, Repoint) or absent (Add the pointer). Callers pass `allowChange: true` for Fix and Repoint and `false` for Add the pointer, which is an addition.
- Also extract `SpecResolve`'s verdict and message helpers into `core/lib/utils/spec-hub/SpecVerdict.js` (see Notes in [node.md](../node.md)). `SpecResolve` delegates to it, and its output is unchanged.

## Files to Change
- `core/lib/services/GuardedIssueBodyPush.js` — new: the fetch, guard and PATCH service.
- `core/lib/commands/shared/IssueBodyPush.js` — delegates to the service.
- `core/lib/utils/spec-hub/SpecVerdict.js` — new: the extracted verdict and message helpers.
- `core/lib/commands/shared/SpecResolve.js` — delegates to `SpecVerdict`.
- `core/spec/lib/services/GuardedIssueBodyPush_spec.js` — new: unit specs for the service.
- `core/spec/lib/utils/spec-hub/SpecVerdict_spec.js` — new: unit specs for the helpers.
