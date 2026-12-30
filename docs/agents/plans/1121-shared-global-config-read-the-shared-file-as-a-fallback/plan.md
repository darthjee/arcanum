# Plan: Shared global config: read the shared file as a fallback

Issue: [1121](../../issues/1121-shared-global-config-read-the-shared-file-as-a-fallback.md)

## Overview
Add `~/.arcanum/config.json` as a read fallback after the harness global file, in the shell and JavaScript readers, and report the two global sources separately.

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Agents involved

- [shared](shared.md)
- [node](node.md)
- [scripter](scripter.md)
- [client](client.md)
- [skill-writer](skill-writer.md)
- [architect](architect.md)

## Shared contracts

- Harness file: `arcanum-config.json` in `CLAUDE_CONFIG_DIR`, else `$HOME/.claude`; unresolved when both are unset or empty. Shared file: `$HOME/.arcanum/config.json`; unresolved when `HOME` is unset or empty.
- "Defines": non-null value at the full key path. An empty string, `false`, `0` and `[]` define it.
- Both files are the `global` tier. All keys of a call are tried in the harness file before the shared one. No merging of arrays or objects.
- New module `shared/lib/config/globalFiles.js` (owner: shared), the only JS place that resolves the two locations: `harnessDir(env)`, `harnessFile(env)`, `sharedFile(env)`, each returning a path or `null`.
- `ConfigChain#readWithSource`: a global result adds `origin` (`harness` or `shared`).
- `ConfigChain#readTiers`: the `global` entry keeps `file`, `set`, `value`, `allowed`; adds `origin` (only when set) and `sources: [{origin:'harness', file, set, value?}, {origin:'shared', file, set, value?}]`. When neither sets the key, `file` is the harness file, or the shared one when the harness location is unresolved.
- `ConfigChain#tierFile(repoPath, 'global')` stays the harness file: write targeting is #1122.
- `/arcanum-check-config` JSON: `global` = `{file, set, value?, sources: {harness: {file,set,value?}, shared: {file,set,value?}}}` (plus `allowed`/`ignored` as today); `final` adds `origin` when `source` is `global`.
- Out of scope: write targeting and unset (#1122), Docker mounts and `ARCANUM_HOST_HOME` (#1123), migration pointers and seed entry (#1124), CLI `--shared`, output formats, warnings, `list`/`info`/`doctor` and guides (#1125), version skew (#1126).
- Every spec that may reach a global file uses a temporary `HOME`, never the developer's.
