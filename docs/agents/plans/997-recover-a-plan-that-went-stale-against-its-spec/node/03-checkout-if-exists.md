# Add --if-exists to checkout-from-main

Native half of contract 2. `AutoFixAllCheckoutFromMain.run` accepts an optional `--if-exists` after the id. After the fetch, when neither `refs/heads/issue-<id>` nor `refs/remotes/origin/issue-<id>` exists (it already has a `show-ref` helper), it returns `BRANCH=issue-<id>\nSTATUS=absent\n` without checking anything out. Without the flag, or when the branch exists, behavior is unchanged. Reject unknown extra arguments as today's argument validation does.

Add unit cases in `AutoFixAllCheckoutFromMain_spec.js`: absent, local-only and remote-only with the flag, and no flag unchanged. Add parity cases in `core/spec/bin/autoFixAllCheckoutFromMainParity/` (e.g. a new `if_exists_spec.js`, and the flag in `argument_validation_spec.js`), using `autoFixAllCheckoutFromMainParitySetup.js`. Those parity specs run against scripter's shell twin.

## Files to Change
- `core/lib/commands/auto-fix-all/AutoFixAllCheckoutFromMain.js` — the `--if-exists` flag and `STATUS=absent`.
- `core/spec/lib/commands/auto-fix-all/AutoFixAllCheckoutFromMain_spec.js` — unit cases.
- `core/spec/bin/autoFixAllCheckoutFromMainParity/if_exists_spec.js` — new parity cases.
- `core/spec/bin/autoFixAllCheckoutFromMainParity/argument_validation_spec.js` — the flag accepted, unknown flags rejected.
