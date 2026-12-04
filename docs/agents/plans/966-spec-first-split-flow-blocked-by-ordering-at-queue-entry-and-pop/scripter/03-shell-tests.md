# Shell tests

Provide the `gh`/fetch fixtures the parity specs need (blocked_by responses for each case in node's step 04), coordinating with node so that `core/spec/bin/autoFixAllQueueParity` runs the same fixture set against both engines. Add any shell-only test the repo convention requires for `issue_blockers.sh` (routing is covered by node's engine-dispatch spec).

## Files to Change
- `core/spec/bin/autoFixAllQueueParity/*` fixtures — shared with node.
