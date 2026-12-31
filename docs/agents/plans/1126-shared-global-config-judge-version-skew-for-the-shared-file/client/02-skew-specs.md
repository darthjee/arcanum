# Cover skew and the note with specs
Add unit specs for `sharedSkew` (missing, malformed, no pointer with and without harness folder, ahead, behind, `shared` versus `global` counting), `seedRelease` and `mayBeOlderInstall`. Add command specs, with a temporary `HOME`, for: ahead shared file on `unset` and `set --global --shared` (exit `5`, then `--force`), the `global (shared)` label in refusals and `list`/`doctor`/`info` warnings, a shortcut write, `setup` and `agents email edit` on an ahead file, harness ahead with a shared write succeeding; behind warnings; the older-install note on `unset`, `--shared` writes, a shortcut, `setup` and `agents email edit`, no note without a harness folder or harness file, and `doctor` silent when the shared file holds only its pointer.

Relies on: [runtime.md](../../../specs/harness-neutral-global-config/runtime.md#version-skew)

## Files to Change
- `cli/spec/lib/skew_spec.js`
- `cli/spec/lib/commands/config/sharedWrites_spec.js` (or a sibling spec file)
