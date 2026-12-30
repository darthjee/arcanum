# CLI

This part specifies `arcanum config` behaviour for the shared and harness-global sources. The two files and the targeting rules are defined in [writes.md](writes.md).

## Current behaviour

- The CLI knows three tiers: `local`, `repo`, and `global` (`cli/lib/tierFiles.js`).
- The global directory comes from `--claude-config-dir`, then `CLAUDE_CONFIG_DIR`, then `$HOME/.claude` (`cli/lib/target.js`).
- Global writes are refused when that directory is unresolved, missing, or not a directory (`cli/lib/writeTier.js`).
- A malformed file warns and reads as empty; a write to it is refused.

## Naming the two sources

- The tier stays `global` everywhere: tier flags, `keys.json`, and the `tier` and `source` fields. There is no fourth tier.
- A field named `origin`, with value `harness` or `shared`, tells the two global files apart. It appears only on global results, next to the existing `file`.
- Human output keeps the `global` label. Where the path is shown, the path tells the files apart; where it is not, the shared file is labelled `global (shared)`.
- Existing output stays the same when only the harness file exists, apart from the added fields and rows that say the shared file is missing.

## Targeting one file

- `--global` means both global files: reads resolve harness then shared, and writes follow [writes.md](writes.md#choosing-the-target).
- `--claude-config-dir <dir>` on a global write targets that harness file. On a read it only chooses which harness file is read; the shared file is still read after it.
- `--shared` is a new flag that narrows `--global` to the shared file, on `set`, `unset`, `get`, `list`, and the shortcuts that accept `--global`. It lets a user change or remove a value that a harness file shadows.
- `--shared` without `--global`, or together with `--claude-config-dir`, is a usage error. A shortcut whose default write tier is `global` still needs `--global --shared`.
- A key that does not allow the `global` tier is refused as today.

## Refusals

- A missing harness directory no longer refuses a global write, which goes to the shared file. A `--claude-config-dir` that does not exist stays a usage error.
- A harness location that is not a directory keeps exiting `4`, for global reads and writes, except with `--shared`.
- A write whose target is unresolved (the shared file with `HOME` unset) exits `4`, with a hint to pass `--claude-config-dir`.
- Refusal precedence is unchanged: usage, target (`4`), malformed file (`7`), registry (`3`), skew (`5`), lock (`6`). Skew is checked on the file that would be written; how each file's version is judged is specified in [runtime.md](runtime.md#version-skew).
- The target is re-evaluated under the lock, and that result is the one written and reported.

## Read warnings

- A missing default harness directory prints no warning: a user of another harness may never have one.
- A missing directory named by `CLAUDE_CONFIG_DIR` warns that only the shared file is read.
- A malformed file on either side warns, naming the file, and the other file still applies.

## `get`

- Without a tier flag, the resolved value and its source, as today. The path shows which global file won: `value   (global: <file>)`. `--json` adds `file` and, for a global source, `origin`.
- `--global` prints the effective global value; `--global --shared` prints the shared file's value. Exit `1` when unset, as today.
- `--all-tiers` shows one row per source, in precedence order: `local`, `repo`, `global`, `global (shared)`. The winner is marked `<- resolved` and a set value below it `(shadowed)`.
- `--all-tiers --json` keeps `tiers.global` with the effective global value and file, and adds `tiers.global.sources.harness` and `tiers.global.sources.shared`, each with `set`, `value`, and `file`.

## `list`

- `list` and `list --global` show what each file holds, one entry per key per file, not one effective value per key. `get` answers what is effective.
- Shared entries are labelled `global (shared)`. A shared value that the harness file overrides is marked `(shadowed)`.
- `--json` entries for the global tier add `origin` and `shadowed`.
- `list --global --shared` shows only the shared file.

## `set`

- The output names the file written, in the existing shape: `set <key> = <value>   (global: <file>, was: <previous>)`.
- `previous` is what the written file held, not the effective value. `--json` adds `origin`; `file` already names the path.
- With `--shared`, a note on stderr says when the harness file still overrides the key.

## `unset`

- The output names the file changed, in the existing shape: `unset <key>   (global: <file>, was: <previous>)`.
- When the other file still defines the key, the exit code stays `0` and a note on stderr names that file and value. `--json` adds `origin` and `remaining`, which is `null` or `{ "origin", "file", "value" }`.
- When there is nothing to remove, it reports `<key> was not set` against the file it looked at (the harness file by default), with the same note when the other file defines the key.

## `setup`

- Global answers use the default targeting. The wizard does not ask which global file to write, and accepts no `--shared`.
- The `current:` line shows `global (shared)` when the value comes from the shared file.
- The confirmation names the file expected to be written; the summary names the file actually written for each global write.
- Unsetting a value that the other file still supplies prints the same note as `unset`.
- A missing harness directory no longer skips or fails global settings.
- The wizard never moves or copies values between files.

## `info`

- The account section adds a shared config row with its path and `[exists]`, `[missing]`, or `[malformed]`. With `HOME` unset it reports that the shared file is unresolved.
- `--json` adds a top-level `shared` block (`file`, `exists`, and the version and skew fields). The `account` block keeps its shape.
- The shared file's version and skew follow [runtime.md](runtime.md#version-skew).

## `doctor`

- Scans both global files with the same checks. Problems, skipped, and malformed entries for the global tier carry `origin`.
- Hints for the shared file include `--global --shared`.
- A missing shared file is listed as skipped. A malformed one exits `7`, like any tier.
- A shadowed value is not a problem: per-account overrides are intended.

## Shortcuts and help

- Shortcuts delegate to `get`, `set`, and `unset`, so they inherit targeting, output, notes, and exit codes.
- `agents email` labels a value from the shared file `global (shared)` in its listing and detail, with `origin` in `--json`. The `--all-tiers` matrix keeps one `global` column with the effective global value.
- `agents email edit` asks only for the tier, and `global` uses the default targeting.
- `auto-fix-all ignore-checks` does not allow the `global` tier and is unaffected.
- Help describes `global` as the harness file, then `~/.arcanum/config.json`; lists `--shared`; and says that `--claude-config-dir` makes a global write go to that directory's file.

## Version skew

An older CLI does not see the shared file, and an older install does not read it. How far each is reported, including the older-install note on writes and in `doctor`, is specified in [runtime.md](runtime.md#version-skew).

No new prompt is expected. Any prompt keeps the TTY-first scripts with the `AskUserQuestion` fallback.

## Likely implementation surfaces

- CLI config command tree (`cli/lib/commands/config/`), `tierFiles.js`, `writeTier.js`, argument parsing, help, shortcuts, formatting, and doctor checks.
- Shared config APIs consumed by the CLI.

## Testing

- `get`, `list`, `info`, `doctor`, `setup`, `set`, `unset`, and the shortcuts, in human and `--json` modes.
- `--shared` and `--claude-config-dir`, including their usage errors.
- Source reporting and shadowing, a missing shared file, a missing harness directory, unset `HOME`, older-CLI skew, and malformed files, always with a temporary `HOME`.
