# Output override for the generators

Let each generator write somewhere else, so the bump can run it before touching the tree. Without the variable, behaviour is unchanged.

- `scripts/generate_tags_table.sh`: `OUTPUT_TABLE="${TAGS_TABLE_OUTPUT:-<current path>}"`.
- `scripts/generate_entrypoint_migration_status.sh`: `OUTPUT_FILE="${MIGRATION_STATUS_OUTPUT:-<current path>}"`.
- Document the variable in each header comment (and in `--help` for the tags table).
- The generated content must not depend on the output path.

## Files to Change
- `scripts/generate_tags_table.sh` — `TAGS_TABLE_OUTPUT` override.
- `scripts/generate_entrypoint_migration_status.sh` — `MIGRATION_STATUS_OUTPUT` override.
