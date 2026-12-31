# Targeting and version skew

Part of [Arcanum CLI](../arcanum-cli.md). This page describes account/repository resolution and cross-version migration behavior.

## Targets

Every invocation resolves the account and repository once in `cli/lib/target.js`.

### Account

The Claude config directory is selected in this order:

| Source | Rule |
|---|---|
| `--claude-config-dir <dir>` | Wins; the CLI expands leading `~`/`~/`; `~user` is also supported |
| `CLAUDE_CONFIG_DIR` | Used verbatim; no `~` expansion |
| `$HOME/.claude` | Default |
| Unresolved | No flag, environment or HOME |

Account states:

- Unresolved: global reads use an empty tier and warn; writes exit `4`.
- Directory missing: global writes go to the shared file and never create the directory. Reads are silent for the default directory, and warn that only the shared file is read for one named by `CLAUDE_CONFIG_DIR`. A missing `--claude-config-dir` is a usage error.
- Not a directory: global reads and writes exit `4`, except with `--shared`.
- Directory exists with no config file: it defines nothing.
- The CLI never verifies that an Arcanum install exists in the directory.

### Global files

The `global` tier is two files, located by `shared/lib/config/globalFiles.js`: the harness file (`arcanum-config.json` in the account directory) and the shared one (`$HOME/.arcanum/config.json`, unresolved without `HOME`). There is no fourth tier: `tier`, `source` and the tier flags stay `global`, and a field named `origin` (`harness` or `shared`) tells the files apart. Human output keeps the `global` label where the path is shown, and says `global (shared)` where it is not.

- **Reads** go key by key, harness then shared, with no merging; `--claude-config-dir` only chooses the harness file. `get --json` adds `origin`, and `--all-tiers` shows one row per file (`tiers.global.sources` in JSON). `list` and `doctor` cover both files; `list` marks a shared value the harness file overrides `shadowed`.
- **`--shared`** narrows `--global` to the shared file (`set`, `unset`, `get`, `list`, shortcuts). Without `--global`, or with `--claude-config-dir`, it is a usage error.
- **Write target** (`cli/lib/globalTarget.js`, mirroring `GlobalConfigWriter`, which decides again under its locks): `--claude-config-dir` or `--shared` name the file; otherwise a set writes the harness file when it defines the key (non-`null`), else the shared one, and an unset removes from the effective file, one file per call. `CLAUDE_CONFIG_DIR` only locates the harness file.
- **Notes**: a `--shared` set says when the harness file still overrides the key; an unset names the other file when it still defines it (`remaining` in JSON); an unset whose shared file is malformed warns that it could not be checked.

### Repository

The repo is the cwd or `--repo <path>`, normalized through `RepoPath#toplevel`. Missing/not-directory targeting is usage error `2`. A bare repo, non-repo path or missing `git` resolves as no repo; this is a result rather than an error where an explicit repo tier is not required.

| State | Reads | Repo/local writes |
|---|---|---|
| No repo | Only global, with warning | Exit `4` |
| Not configured | Missing tiers are empty | Exit `4`; hint to run `/init-claude` |
| Configured | Normal | Normal; local file is created on first write |

Writing to an unconfigured repo is refused because its missing version pointer would look like `0.0.0`, causing migrations to run against an unfinished repo.

## Version pointers

One CLI may encounter accounts/repos on different Arcanum versions.

| Tier | Pointer |
|---|---|
| Global (harness) | `.migrations.version` in `arcanum-config.json` |
| Global (shared) | `.migrations.version` in `$HOME/.arcanum/config.json` |
| Repo | `.version` in `.claude/configuration/arcanum-repo-config.json` |
| Local | `.migrations.version` in `.claude/state/arcanum-config.json` |

Pointers hold an Arcanum version, not a migration number. Missing or non-string pointers become `0.0.0` and are never considered ahead. The build embeds, per scope, migration-bearing released versions so it can count pending migrations; `global` entries with `"origin": "shared"` are listed apart, under `shared`.

## Skew states

| Status | Condition | Reads | Writes |
|---|---|---|---|
| Ahead | Pointer > CLI | Allowed with warning | Refused `5`; hint to upgrade or pass `--force` |
| Behind | Pointer < CLI and scope has migrations pending | Allowed with warning | Allowed if target pointer passes target-specific checks |
| Up to date | Equal, or behind with no pending shape migration | Silent | Silent |

A write checks only the target tier pointer. A malformed tier file has no skew status and is handled as file error `7`. Skew is measured against tier pointers, never against an Arcanum install path that the CLI cannot reliably locate.

### Shared file

Each global file is judged on its own. A missing shared file has no skew, and neither has a malformed one. With a harness folder, its pointer counts only the `shared` entries; without one, every `global` entry. A write checks only the file it would write. Warnings, `info` and `doctor` label it `global (shared)`.

### Older CLI and older install

An older CLI never reads the shared file, so it may report a shared value as unset. Its only signal is its `ahead` check: once the no-op seed migration (shipped by the first release that reads the shared file) advances the harness pointer, it warns that the global config is newer than the CLI and refuses global writes without `--force`. That signal does not name the shared file, and does not reach a user with no harness folder or who has not run `/arcanum-migrate`. The user guide says to upgrade.

An older arcanum install does not read the shared file either. The CLI cannot locate installs, so it judges by the harness pointer: when a harness file exists and its pointer is behind the seed release (the first released `global` version after `2.8.0`, `LAST_UNAWARE_RELEASE` in `skew.js`), a `set` or `unset` that changes the shared file prints a note, and so does `doctor` when the shared file holds any preference. It never changes the exit code.

> Folded from spec `docs/agents/specs/harness-neutral-global-config/specs.md` by #1114.

The CLI may be ahead of a repo, but the repo tier may remain writable; target-tier checks prevent accidentally writing keys into an unknown shape.
