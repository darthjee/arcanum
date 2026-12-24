# Add unit tests for the Spec Generation exemption

Add tests to `core/spec/lib/commands/shared/SpecPreflight_spec.js`, as a new `describe` sibling to the existing `describe('when the spec is not ready (rule 1)', ...)` block (e.g. `describe('the Spec Generation exemption', ...)`, reusing that block's `beforeEach`/`afterEach` — it already builds `repo`/`getIssue`/`command` against a real `createSpecRepo()` fixture, which this exemption needs for believable `evidence`). Cover exactly these six cases from the issue's "Testing strategy":

1. **The fix.** `Spec Generation` label + `reason: missing` + `history: none` → `PREFLIGHT=ok`, empty `HUB`. Set `getIssue` to resolve `{ body, labels: [{ name: 'Spec Generation' }] }` with `body = POINTER` and no hub file written to `repo` (so the resolver reports `missing`/`history: none`, same as the existing `'fails with the summary auto-plan-issue builds, for a missing spec'` test's setup, minus the label). Assert:
   - `await command.run('994', PLAN_DIR)` equals `output('ok')` (i.e. `'PREFLIGHT=ok\nSUMMARY=\nHUB=\n'`).
   - `drift.check` was **not** called (mirror the existing `'does not read the plan'` test).
2. **Folded spec stays blocked.** Same label and `reason: missing`, but the hub was deleted on purpose (write the hub, commit, then delete it and commit again via `repo`, the same way the resolver's own `history: deleted` fixtures are built elsewhere in `core/spec/lib/utils/spec-hub/SpecResolver_spec.js` or `SpecGitEvidence_spec.js` — reuse that pattern rather than inventing a new one) → still `fail`, with the same `spec not ready: missing at ...` summary shape as today.
3. **Partial hub stays blocked.** Same label, `reason: partial` (reuse the existing `'fails with the summary auto-plan-issue builds, for a partial spec'` test's setup: write the hub with a `## Parts` link to a part that doesn't exist, commit) → still `fail`.
4. **Invalid pointer stays blocked.** Same label, `reason: invalid` (reuse the existing `'fails with the summary auto-plan-issue builds, for an invalid pointer'` test's setup: `body` with mismatched link text/target) → still `fail`.
5. **Regression guard.** Same `missing`/`history: none` setup as case 1, but `getIssue` resolves `{ body, labels: [] }` (no `Spec Generation` label) → unchanged `fail`, identical to today's existing `'fails with the summary auto-plan-issue builds, for a missing spec'` test's assertion.
6. **No effect once ready.** `Spec Generation` label present, but `result.state: 'ready'` (hub now exists — simulating a second run after the first created the file; this can use the lightweight `beforeEach`-level `resolver`/`drift` spies from the outer `describe` instead of the real `repo` fixture, same as the existing `'when the issue declares a ready spec'` tests) → output is identical with or without the label (add the label to `getIssue`'s fixture in one of the existing `ready` tests, e.g. `'is ok when the revision is unchanged (rule 6a)'`, and assert the same `output('ok', '', HUB, [...])` as the unlabelled version).

Follow the file's existing conventions throughout: reuse the `output(...)`/`changed(...)` helpers already defined at the top of the file, and override only the `getIssue`/`result`/`plan`/`body` fixture variables each test needs, the same way every existing test in the file does.

## Files to Change

- `core/spec/lib/commands/shared/SpecPreflight_spec.js` — add the six test cases above.
