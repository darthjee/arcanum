# nextStepPromptParity

Split `spec/bin/nextStepPromptParity_spec.js` (573 lines), one directory per the three top-level `describe` blocks. The factory holds `normalizeUsage`, `runPrompt`, the config writers, `autoConfig` and one temp repo/config dir setup shared by the auto-next and clear-key specs. Move the header contract comment to the factory, shortened only where it repeats itself.

Keep the isolation: `CLAUDE_CONFIG_DIR` and `HOME` in a temp dir, `ARCANUM_TTY_DEVICE` pointing at a missing path, cwd outside the temp repo.

## Files to Change

- `spec/support/factories/nextStepPromptParitySetup.js` — new
- `spec/bin/nextStepPromptParity/no_tty_spec.js` — single and several `--command`, usage errors
- `spec/bin/nextStepPromptParity/auto_next_spec.js` — issue #714 block
- `spec/bin/nextStepPromptParity/clear_key_spec.js` — issue #796 block
- `spec/bin/nextStepPromptParity_spec.js` — delete
