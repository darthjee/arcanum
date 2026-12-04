# The spec-dialogue command

Implement `core/lib/commands/shared/SpecDialogue.js` and register it as `spec-dialogue` in `core/lib/core/commands.js` (module `commands/shared/SpecDialogue.js`, method `run`, `context: 'repo'`). Follow [plan.md → Shared contracts](../plan.md#shared-contracts) exactly.

## Structure
- **Constructor dependencies,** injectable for specs: `githubIssueService`, `resolver` (`SpecResolver`), `restore` (`SpecRestore`), `push` (the guarded push service from step 01), and `tty` (`TtyPrompt`).
- **Non-zero exits** are thrown as `DispatchFailure(stdout, exitCode)`, the way `NextStepPrompt` does.
- **Flow:**
  1. Parse and validate the arguments; on a usage error, exit `1`.
  2. Fetch the live issue body and run `resolver.explain(body)`.
  3. On `none` or `ready`, emit the state lines and return. The exception is `--context split --implementation-split` with no pointer, which shows the anomaly menu.
  4. On `not_ready`, build the option list from the result and evidence only, never from body text, per the option-set table.
  5. If an action flag was given, validate it against the fresh evidence and run the action. Otherwise open the TTY. Without a TTY, emit the exit-`4` fallback. With a TTY, render the messages and the menu with `TtyPrompt`.
  6. After Restore, Fix, Repoint or Add the pointer, re-run the resolver and loop back to step 3 with the new result, keeping the emitted `RESTORED=` lines.
- **Actions:**
  - Restore calls `SpecRestore#restore({ hub, commit, paths })`. For `partial`, `paths` lists the missing parts and `commit` is the latest deletion commit among them.
  - Fix and Add the pointer read a line on the TTY (or take the flag value). They validate it with `SpecHubPointer.format` and the allowlist. A rejected path re-asks on the TTY, or exits `2` for a flag. A valid path is pushed through the guarded push service.
  - Repoint takes `renamed_to` from the fresh evidence and pushes it with `allowChange: true`.
- **Sanitising:** strip every C0 (`\x00-\x1F`), DEL (`\x7F`) and C1 (`\x80-\x9F`) control character, including ESC, from every issue-derived string (`source_line`, paths, messages) before writing it to the TTY or stdout.
- **SIGINT:** install a handler for the prompt's duration that closes the TTY and exits `130`. EOF, Ctrl-D or a TTY read failure gives `CHOICE=abort`, exit `0`.
- **Messages:** use `SpecVerdict` (step 01) for the contradiction line and the fold provenance footer.

## Files to Change
- `core/lib/commands/shared/SpecDialogue.js` — new: the command.
- `core/lib/core/commands.js` — register `spec-dialogue` and add it to the header comment's list of `context: 'repo'` commands.
