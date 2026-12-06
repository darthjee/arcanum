# Document the recovery in spec-pipeline.md

In `docs/agents/architecture/spec-pipeline.md`:

- **Fix-step preflight:** change the `<hint>` definition to `; run /plan-issue <issue_id> to re-plan or re-stamp`. Rewrite the "The hint" paragraph to say it names the supported recovery, `plan-issue`'s stale-plan step.
- **New "Stale-plan recovery" section** (after "Fix-step preflight"), documenting contract 1:
  - the command and shim;
  - "stale" defined as the preflight's `spec changed since planning:` verdict, with `KIND` mapped to the rows;
  - the options and why re-stamp is limited to row 6c;
  - the diff baseline;
  - the output lines and exit codes;
  - that `auto-plan-issue` never calls it (#939), with a link to `plan-issue`'s step.
- **"Plan stamp and drift check" scope paragraph:** note that re-stamping happens only through `plan-recovery --restamp`, never by hand.

## Files to Change
- `docs/agents/architecture/spec-pipeline.md` — the hint text and the new section.
