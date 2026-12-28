# SpecPreflight

Split `spec/lib/commands/shared/SpecPreflight_spec.js` (397 lines). The factory holds the spy setup, `output`, `changed`, the shared constants, one `byHand` (now duplicated) and the temp-repo setup used by the "not ready" and "Spec Generation" blocks. This `output` has a different signature from the one in `specTopic.js`; keep it separate.

## Files to Change

- `spec/support/factories/specPreflightFixture.js` — new
- `spec/lib/commands/shared/SpecPreflight/verdicts_spec.js` — no spec, ready spec, recovery hint, `#inspect`
- `spec/lib/commands/shared/SpecPreflight/not_ready_spec.js` — not ready (rule 1), Spec Generation exemption
- `spec/lib/commands/shared/SpecPreflight_spec.js` — delete
