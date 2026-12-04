# Specs for spec-dialogue

Cover the command with `FakeTty`, `gitFixtureRepo` and `fakeGhBin`, or injected doubles, mirroring `SpecResolve_spec.js`, `IssueBodyPush_spec.js` and `NextStepPrompt_spec.js`.

## Cases
- **`none` and `ready`:** no TTY read, and `STATE=` / `HUB=` / `PART=` in `## Parts` order. This covers acceptance #3's script side.
- **Acceptance #5:** add-then-delete fixture. Restore is offered with the deletion commit. Choosing it writes only absent paths, prints `RESTORED=`, and re-resolves to `ready`.
- **Restore when some target paths already exist:** nothing is overwritten.
- **`partial` with parts deleted in different commits:** the latest deletion commit is offered, and a part still missing prompts again.
- **`renamed_to` evidence:** Repoint is offered and Restore is not. Repoint pushes with `allowChange: true`. A rename target that is itself `not_ready` prompts again.
- **`invalid`:** Fix only, with no Write. A rejected TTY path re-asks with no cap. A valid one pushes with `allowChange: true` and re-resolves.
- **Re-invocation flags:**
  - `--fix-path` and `--add-pointer-path` exit `2` with `REJECTED=` on bad paths;
  - `--restore` with a sha not in the evidence exits `2`;
  - `--repoint` with no `renamed_to` exits `2`.
- **Split context:** `proceed` becomes `normal_split`. With `--implementation-split` and no pointer, the anomaly menu appears, and Add the pointer pushes without `allowChange`. Without the flag, a pointer-less issue gives `STATE=none` and no prompt.
- **Acceptance #10 (dialogue side):** for every `reason`, every evidence shape and the split context, the `OPTION=` lines on exit `4` equal the options the `FakeTty` run rendered, in order. Write this as a shared example under `core/spec/support/sharedExamples/` so #960's `spec_flow_prompt` spec can reuse it.
- **Dismissal:** EOF, Ctrl-D or the TTY closing gives `CHOICE=abort`. SIGINT exits `130`.
- **Control characters:** ESC and other C0/C1 characters in `source_line` and paths are stripped from the TTY, `MESSAGE=` and `OPTION=` output.
- **Push failures:** a guard refusal or `gh` error exits `1`, and the resolver is not re-run.
- **`auto-plan-issue` never reaches this command:** nothing to test here (#963).

## Files to Change
- `core/spec/lib/commands/shared/SpecDialogue_spec.js` — new.
- `core/spec/support/sharedExamples/` — new: the no-TTY option-parity shared example.
- `core/spec/lib/core/commands_spec.js` — the registry includes `spec-dialogue`.
