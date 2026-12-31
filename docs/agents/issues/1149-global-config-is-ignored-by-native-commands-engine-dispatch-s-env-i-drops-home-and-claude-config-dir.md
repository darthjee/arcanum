## Problem

`_engine_dispatch_run_native` (`arcanum/_lib/engine_dispatch.sh`) runs `core/bin/arcanum` under `env -i`, passing `PATH`, `ARCANUM_REPO_PATH` and only the env vars each caller names. On the host, `HOME` and `CLAUDE_CONFIG_DIR` are not forwarded by default.

`ConfigChain` needs those to locate the global config files (`core/lib/.../globalFiles.js`). Without them, the global tier is silently skipped and the key falls back to its default.

## Impact

With `auto-fix-all.clear_context: true` and `auto-fix-all.finish_on_empty_queue: true` set only in the global config:

- `auto-fix-all` does not clear context between issues.
- It keeps waiting for new IDs instead of finishing when the queue empties.

No warning is printed. Other keys read from the global tier by native commands that don't receive these variables are probably affected too (not verified).

## Reproduction

With both keys set only in `$CLAUDE_CONFIG_DIR/arcanum-config.json`, from the skills folder:

```bash
# enabled (exit 0)
core/bin/arcanum auto-fix-all-config-is-enabled "$REPO" clear_context

# disabled (exit 1), same as what config.sh does
env -i PATH="$PATH" ARCANUM_REPO_PATH="$REPO" \
  core/bin/arcanum auto-fix-all-config-is-enabled "$REPO" clear_context
```

`auto-fix-all/scripts/config.sh is-enabled "$REPO" clear_context` also exits 1. `finish_on_empty_queue` behaves the same way.

## Suggested fix

Have `_engine_dispatch_run_native` always forward `HOME` and `CLAUDE_CONFIG_DIR` when set.

## Acceptance criteria

- A key set only in the harness global config (`CLAUDE_CONFIG_DIR`) is honoured through `config.sh`.
- The same holds for the shared global config (`$HOME/.arcanum/config.json`).
- A spec covers the dispatch path, not only `core/bin/arcanum` called directly, using an isolated `HOME`.

## Workaround

Set the keys in the repo's local tier, `.claude/state/arcanum-config.json`.

## Scope

In scope:

- Preserve the native dispatch environment needed to resolve both global config tiers: `HOME` and `CLAUDE_CONFIG_DIR`.
- Cover native host dispatch through `_engine_dispatch_run_native`, including entrypoints that call native `core/bin/arcanum` after an engine-dispatch shim.
- Cover the harness-global file under `CLAUDE_CONFIG_DIR` and the shared global file under `$HOME/.arcanum/config.json`.
- Verify behavior with isolated temporary locations so the machine's real global config cannot mask a failure.

Out of scope:

- Replacing `env -i` with ambient-environment passthrough or forwarding unrelated variables.
- Changing the docker dispatch contract: docker forwards and mounts the global-config files separately, only for entrypoints that declare `--needs=global-config` (see Follow-ups for those that do not).
- Moving global config resolution into `core/bin/arcanum` or using repo-local config as a substitute.

## Selected solution

Forward `HOME` and `CLAUDE_CONFIG_DIR` by name only when set from `_engine_dispatch_run_native`, while retaining `env -i` and the explicit allowlist for all other variables. This is narrower and more secure than ambient passthrough, fixes every native command that consults the global tier, and avoids duplicating the two names across each entrypoint shim.

Preserve unset and empty-variable behavior: only add an assignment when the variable is set and non-empty. If only `CLAUDE_CONFIG_DIR` is set, it locates the harness tier and `HOME` remains unset for shared-tier resolution unless set too. If both are unset, native config resolution remains unresolved rather than silently inventing locations.

Other options were considered:

- **Forward every environment variable:** rejected because it defeats the security and isolation guarantees of `env -i` and broadens the native process surface unnecessarily.
- **Update each shim's allowlist independently:** viable, but more repetitive and likely to miss native commands that read global config.
- **Change ConfigChain or core/bin/arcanum to derive locations from ARCANUM_REPO_PATH:** rejected because repo-local state must not become the source of cross-project global configuration.

## Edge cases

- `HOME` set, `CLAUDE_CONFIG_DIR` unset: shared `$HOME/.arcanum/config.json` is available; harness config falls back according to existing `globalFiles` rules.
- `CLAUDE_CONFIG_DIR` set, `HOME` unset: harness config is available; shared config remains unresolved.
- Both set: harness config has the existing precedence and shared config remains the fallback tier.
- Both unset or empty: preserve the current no-location behavior and do not create or default config files.
- Docker mode: keep the existing infrastructure forwarding/mounting path, and do not alter host `env -i` behavior by adding broad host-only variables.

## Backward compatibility

This is additive: shell implementations and docker behavior keep their current contracts. Native execution gains only the two documented global-config locations, so existing repo-local and configured native behavior remains unchanged. Unrelated environment variables continue to require an explicit allowlist entry.

## Testing strategy

Add a dispatch-level regression test that runs a native entrypoint through `_engine_dispatch_run_native` with an isolated `HOME` and `CLAUDE_CONFIG_DIR`, then verifies a key is resolved from each global tier separately. Also retain an isolated-neither case proving neither global file leaks into the native process.

Update shell/spec coverage around `engine_dispatch.sh` rather than testing `core/bin/arcanum` directly only: the regression must prove the dispatch function passes the locations to the native process and that the native config reader consumes them. Include a shim or subcommand representative of the reported `config.sh` path, plus assert that an unrelated variable remains stripped.

## Performance, security, and migration

- Performance impact is negligible: one small environment allowlist per native process.
- Only two path variables are added; no credential variable or arbitrary environment is forwarded. `HOME` does, however, let every native command and its `git`/`gh` child processes reach what lives under it (`~/.gitconfig`, `gh` auth), as the shims that already allowlist `HOME` do today.
- No migration is required because this fixes runtime environment propagation and does not change config file formats, keys, or precedence.
- No interactive script, new top-level folder, or specialist ownership change is introduced.

## Documentation

Update the statements the fix makes outdated:

- The `_engine_dispatch_run_native` header comment in `arcanum/_lib/engine_dispatch.sh`, including "On the host it forwards nothing extra", and the `engine_dispatch` note on what native runs receive.
- The description of the native `env -i` environment in `docs/agents/architecture/docker-engine.md` (and `script-engine.md` where it refers to the same allowlist).

## Autonomous decisions

- **Scope boundaries:** limit the fix to forwarding `HOME` and `CLAUDE_CONFIG_DIR` through native dispatch; unrelated variables stay isolated (assumption: the issue's goal is global config parity, not general environment passthrough).
- **Alternative solutions:** choose a narrow dispatch-level forwarding fix rather than per-shim allowlists or broad `env -i` passthrough (assumption: dispatch-level handling is the smallest complete fix).
- **Edge cases:** cover set/unset/empty combinations for both locations and preserve existing tier resolution rules (assumption: unset and empty locations must not manufacture fallback paths).
- **Backward compatibility:** keep shell and docker contracts unchanged; native behavior gains only the two config locations (assumption: additive forwarding is non-breaking).
- **Testing strategy:** verify both global tiers and an unrelated-variable isolation case through the real dispatch path with isolated directories.
- **Performance & security considerations:** negligible overhead and minimal security exposure; continue stripping unrelated variables.
- **Migration needed?:** not applicable; no persisted format or migration is required.
- **Script-driven interaction?:** not applicable; this issue changes native dispatch environment propagation, not skill confirmation or selection flows.
- **New root-level folder?:** not applicable; no new top-level folder is introduced.
- **Native dispatch consistency:** apply the fix in `_engine_dispatch_run_native` so all native entrypoints receive the same global-config locations (assumption: central dispatch is preferable to a caller-by-caller allowlist).
- **Docker dispatch:** not applicable to host forwarding; leave the existing docker global-config mount and environment handling intact.
- **Documentation:** update the dispatch comments and the native environment description in `docs/agents/architecture/` (the codebase keeps these as the dispatch contract).
- **Existing per-shim `HOME`/`CLAUDE_CONFIG_DIR` allowlist entries:** leave them as they are; a repeated assignment is harmless (assumption: removing them is cleanup outside the fix).
- **`HOME` reaching `git`/`gh`:** accepted for every native command (the issue asks for `HOME` to be forwarded, and the shared global file cannot be located without it).
- **Specs that relied on a stripped `HOME`:** run the dispatch specs with an isolated `HOME` and adjust any that only passed because `HOME` was dropped, so the developer's real `gh` auth or git config never reaches them (assumption: test-only adjustment is the smallest change).
- **Test placement:** extend `arcanum/_lib/test_engine_dispatch.sh` and add a dispatch-level spec under `core/spec/bin/` that goes through `auto-fix-all/scripts/config.sh` (existing convention for dispatch coverage).
- **Agent ownership:** `scripter` for `arcanum/_lib/`, `node` for `core/spec/`, `architect` for `docs/agents/`.
- **Acceptance criteria under `engine.mode=docker`:** the criteria apply to native dispatch on the host; the docker path is not changed here (the issue keeps the docker contract out of scope).

## Follow-ups

- Under `engine.mode=docker`, `auto-fix-all/scripts/config.sh` declares no `--needs=global-config`, so the container gets neither global config file and a key set only there is likely still ignored (not reproduced). Other shims without that tag may be affected too and are worth auditing.
