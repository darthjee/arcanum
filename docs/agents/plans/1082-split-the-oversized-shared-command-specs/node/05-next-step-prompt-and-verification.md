# NextStepPrompt and verification

Split `spec/lib/commands/shared/NextStepPrompt_spec.js` (374 lines). The factory holds the hooks, `newCommand`, `writeRepoConfig` and `evaluate`, with `tty`, `env`, `devices` and `stderr` on the state object so specs can replace them.

Then verify against the baseline: identical sorted spec names, `yarn test` and `yarn lint` pass, coverage does not drop, and every new file is under 300 lines.

## Files to Change

- `spec/support/factories/nextStepPromptFixture.js` — new
- `spec/lib/commands/shared/NextStepPrompt/validation_and_auto_spec.js` — argument validation, auto mode
- `spec/lib/commands/shared/NextStepPrompt/clear_key_spec.js` — clear key
- `spec/lib/commands/shared/NextStepPrompt/tty_and_run_spec.js` — TTY prompt, `#run`
- `spec/lib/commands/shared/NextStepPrompt_spec.js` — delete
