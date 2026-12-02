# The kebab-case topic rule in pointer.md
The user approved one amendment to the spec, so it states the rule that step 01 enforces. In `docs/agents/specs/spec-first-split-flow/pointer.md`, under `## Validation`, add one bullet:

- `<topic>` is a single kebab-case segment matching `[a-z0-9]+(-[a-z0-9]+)*`, as `docs/agents/specs.md` requires for topic names. Any other topic is `invalid`.

Change nothing else in the spec. This edit falls under `node`'s ownership of `docs/agents/` updates for the `core/` parts it builds.

## Files to Change
- `docs/agents/specs/spec-first-split-flow/pointer.md`: add the kebab-case `<topic>` bullet under "Validation".
