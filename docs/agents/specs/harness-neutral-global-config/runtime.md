# Runtime

This part outlines migrations and runtime constraints for sharing a global configuration file across harnesses.

## Intended decisions

- Keep migrations scoped to the file they describe: the harness file keeps its existing pointer, and the shared file gets its own pointer only when a migration first targets it.
- When no harness-global file location exists, migrations use the shared file.
- Docker mounts the shared file read-only for commands that declare `--needs=global-config`, alongside the harness-global mount.
- Preserve version-skew behavior so newer and older CLIs can coexist without silently discarding or hiding values.
- Keep existing harness directory resolution in one place without introducing a harness-specific shared-directory rule.
- Use no new root-level directory or environment variable to relocate `~/.arcanum`.

## Likely implementation surfaces

- Migration version-pointer logic and config migration dispatch.
- Docker engine mounts and command capability declarations.
- Runtime configuration initialization and harness adapter boundaries.

## Testing

- Cover migration pointer ownership and no-harness-location behavior.
- Cover Docker read-only shared and harness mount combinations.
- Cover version skew and runtime behavior with temporary `HOME` and temporary harness directories.
