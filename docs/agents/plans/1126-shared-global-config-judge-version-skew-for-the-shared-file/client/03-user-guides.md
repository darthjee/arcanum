# Document older CLI behaviour
Cover the whole "Older CLI" section: the only signal is the existing `ahead` check once `/arcanum-migrate` advanced the harness pointer (warns the global config is newer, suggests upgrading, refuses global writes without `--force`); it does not name the shared file and its `doctor` adds nothing; no signal for a user who never migrated or has no harness folder. Mention the `doctor` note under older installs, and that the shared file's skew is judged separately in the exit `5` entry.

Relies on: [runtime.md](../../../specs/harness-neutral-global-config/runtime.md#older-cli)

## Files to Change
- `docs/guides/arcanum-cli.md`
- `docs/guides/arcanum-global-config.md`
