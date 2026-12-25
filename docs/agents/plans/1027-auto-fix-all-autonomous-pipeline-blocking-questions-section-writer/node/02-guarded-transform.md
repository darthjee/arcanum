# Single-fetch guarded transform

Add a method to `GuardedIssueBodyPush` that fetches the live body once, applies a caller-supplied transform, runs `SpecPushGuard` and PATCHes the result, without `--allow-pointer-change` and without a title. A transform that reports "no change" skips the PATCH. The caller must be able to tell a fetch failure from a push failure, and recover the fetched body or parsed entries on the latter. Existing `push` and `pushPointer` behave as before.

Relies on: [where the question is written](../../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#where-the-question-is-written)

## Files to Change
- `core/lib/services/GuardedIssueBodyPush.js` — the transform method.
- `core/spec/lib/services/` — its specs.
