# Create the part outlines

Create four short outline files beside the hub. Each outline should identify the topic, the intended decisions or behavior to detail later, and its likely implementation/test surfaces without turning this generation step into the full specification.

## Files to Change
- `docs/agents/specs/harness-neutral-global-config/resolution.md` — outline key-by-key precedence and fall-through across local, repo, harness-global, and shared-global configuration.
- `docs/agents/specs/harness-neutral-global-config/writes.md` — outline write targeting, unset behavior, locking, atomic writes, malformed files, and output guarantees.
- `docs/agents/specs/harness-neutral-global-config/cli.md` — outline config get/list/set/unset/setup/info/doctor, explicit targeting, source reporting, and version-skew behavior.
- `docs/agents/specs/harness-neutral-global-config/runtime.md` — outline migrations, Docker global-config mounting, version skew, and runtime constraints.
