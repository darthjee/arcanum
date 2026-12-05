# Preflight

Run the fold preflight before editing anything:

```bash
arcanum/_lib/spec_fold_check.sh "$REPO_PATH" docs/agents/specs/spec-first-split-flow/specs.md 946
```

It must print `STATUS=pass`. It reads the hub from the base ref, so it passes only after #990 has moved the hub to `Implementing` and relaxed the status check on main.

On `STATUS=fail`, stop the fold and report every `FAIL=` line. Do not edit the hub or the map to make it pass.

## Files to Change
- None: this step is read-only.
