# Older-install note on unset
`unset` never prints the older-install note. A global unset that changes the shared file is a write that lands there, so it must print it, under the same conditions as `set` (file changed, harness file present and behind the seed release). Use one helper for both, covering `config unset`, shortcut `--unset`, `agents email` unsets and the `setup` unset. Update the architecture doc if its wording needs it.

Relies on: [runtime.md](../../../specs/harness-neutral-global-config/runtime.md#older-install)

## Files to Change
- `cli/lib/globalTarget.js` — shared helper for the note
- `cli/lib/commands/config/unset.js` — print it
- `docs/agents/architecture/arcanum-cli/targeting.md` — if needed
