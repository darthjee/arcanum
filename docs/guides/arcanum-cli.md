# Guide: The Arcanum CLI

The `arcanum` command lets you inspect and change Arcanum's configuration from a terminal, without hand-editing JSON or opening a Claude session. It reads and writes the same configuration files the skills use, with the same rules and the same lock.

It is optional: the Arcanum installer and updater offer to install it, and it can also be installed on its own. It is not the internal `core/bin/arcanum` dispatcher that the skills call, which is never on your `PATH`.

## Setup

Installing or updating Arcanum asks whether to install or update the CLI, at the same version as Arcanum (`Install arcanum-cli@<version> globally (npm i -g)? [Y/n]`). `ARCANUM_SKIP_CLI=1` skips that question without calling `node` or `npm`. If you answer no, if there is no TTY, or if the install fails, Arcanum still installs or updates, and a warning prints the manual command. `/arcanum-update` asks the same question in chat. See the [README's Installation and Updating sections](../../README.md#installation) for the details.

A `git clone` install of Arcanum does not get the CLI from the clone, and its first update after the release that added this step does not offer it either. Run `npm i -g arcanum-cli` once, or accept the global migration `arcanum/migrations/repos/2.3.0/001.sh` in `/arcanum-migrate`. See the README's [one-time note for `git clone` installs](../../README.md#updating).

To install it on its own:

```bash
npm i -g arcanum-cli
arcanum --version
```

You need Node.js 22.13.0 or newer. One install serves every Arcanum install and every Claude account on the machine.

### Updating the CLI

Updating Arcanum also offers to update the CLI, to the version matching Arcanum. `arcanum self-update` instead updates it to the latest release, at any time:

```console
$ arcanum self-update
arcanum: note: updating arcanum-cli 2.2.3 → 2.3.0...
Updated arcanum-cli 2.2.3 → 2.3.0
```

`arcanum self-update` looks up the latest release on your configured npm registry and, when your CLI is older, installs that exact version with `npm i -g --ignore-scripts arcanum-cli@<version>`. There is no prompt: running the command is the consent. When you're already on the latest release, or on something newer (a prerelease or a local build), it says so and changes nothing. `--json` prints `{"status":"updated"|"up_to_date"|"newer","from":...,"to":...,"latest":...}`.

It only updates the global install it is running from, and refuses (exit `4`) anything else:

- **A linked checkout** (`npm link`): update it with `git pull` and a rebuild instead.
- **Not the global copy** (`npx`, a project's `node_modules/.bin/arcanum`, a source run, or a different Node/npm on `PATH`, e.g. with nvm): run `npm i -g arcanum-cli@latest`, or update it through the project's package manager.

If npm says the global prefix is not writable (`EACCES`), fix its permissions or switch to a user-owned prefix (`npm config set prefix ~/.npm-global`). arcanum never retries with `sudo`. It is not supported on Windows: use `npm i -g arcanum-cli@latest` there.

Releases are published from CI (CircleCI) through npm trusted publishing, with no long-lived npm token. npm does not attach provenance to CircleCI publishes, so `npm audit signatures` verifies the registry signatures but has no provenance attestation to check.

## The three tiers

| Tier | Flag | File | Use it for |
| --- | --- | --- | --- |
| Local | `--local` | `.claude/state/arcanum-config.json` (gitignored) | Your own settings for one repo |
| Repo | `--repo` | `.claude/configuration/arcanum-repo-config.json` (committed) | Settings the whole team shares |
| Global | `--global` | `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/arcanum-config.json`, then `$HOME/.arcanum/config.json` | Your defaults across every repo |

When a skill reads a key, local wins over repo, which wins over global. See [the repo config guide](arcanum-repo-config.md) and [the global config guide](arcanum-global-config.md) for what lives where.

## The shared global file

The global tier is two files: the **harness file** of your account (`arcanum-config.json` in the Claude config dir) and the **shared file**, `~/.arcanum/config.json`, read by every account and harness. See [the global config guide](arcanum-global-config.md).

**Upgrade the CLI** (`arcanum self-update`) before relying on the shared file: an older CLI does not read it, and may report a shared value as unset.

```console
$ arcanum config set git.email 'me+{agent}@example.com' --global
set git.email = me+{agent}@example.com   (global: /Users/x/.arcanum/config.json, was: unset)

$ arcanum config get git.email --all-tiers
local             -                         (unset)
repo              -                         (unset)
global            -                         (unset)
global (shared)   me+{agent}@example.com    <- resolved
```

- **Writing.** A `--global` write changes the harness file when it already defines the key, and the shared file otherwise. The output names the file.
- **The shared file only.** Add `--shared` to `--global` (on `set`, `unset`, `get`, `list` and the shortcuts) to change or remove a value your harness file shadows. A note says when the harness file still overrides it.
- **One account only.** `--claude-config-dir <dir>` writes that directory's file.
- **Removing.** `unset --global` removes the key from one file per call, and notes when the other still holds it. Removing a shared value affects every account that does not override it.
- **Where values come from.** `list` and `doctor` cover both files, shared entries labelled `global (shared)` (and `(shadowed)` when the harness file overrides them). `info` shows the shared file's state.

### Older CLIs

An older CLI does not read the shared file, and may report a shared value as unset. It can't be changed after the fact, so its only signal is the check it already has: once `/arcanum-migrate` has advanced your harness file's version pointer, it warns that the global config is newer than the CLI, suggests upgrading, and refuses global writes unless you pass `--force`.

That signal is limited:

- it does not name the shared file, and the older CLI's `doctor` adds nothing about it;
- you get no signal at all if you never ran `/arcanum-migrate`, or if the account has no Claude config dir.

So don't wait for a warning: upgrade with `arcanum self-update` (or `npm i -g arcanum-cli@latest`).

### Older installs

An older arcanum install does not read the shared file either. The CLI can't find your installs, so it judges by the harness file: when that file exists and its version pointer shows it hasn't been migrated to a release that reads the shared file, then:

- a `set` or `unset` that changes the shared file succeeds, with a note that the account may not read it until arcanum is updated and migrated;
- `doctor` prints the same note while the shared file holds any preference. It is not counted as a problem and does not change the exit code.

Run `/arcanum-update`, then `/arcanum-migrate`, on that account. Without a harness file there is no note.

## Everyday use

**See where you are.** Start with `info`. It shows which Claude config dir and which repo the CLI targets, which files exist, and whether they need migrating:

```bash
arcanum config info
```

**Read a value.** `get` prints the value that wins and the tier it came from:

```console
$ arcanum config get engine.mode
native   (repo: .claude/configuration/arcanum-repo-config.json)
```

Add a tier flag to read only that tier (the raw value, handy in scripts), or `--all-tiers` to see what each tier holds, including shadowed values. An unset key prints `(unset)`, with the registry default when there is one, and exits `1`.

A key is only read from the tiers it is allowed in (`git.safe_branch`, for instance, is read from the local and global tiers, so a value in the committed repo config is ignored). A value left in another tier is ignored: `--all-tiers` and `config list` mark it `(ignored: tier not allowed)`, and reading that tier directly prints the value with a warning that arcanum does not read it from there. To list every such value (plus unknown keys and invalid values) in one go, run `arcanum config doctor`; it exits `3` when it finds any.

**Write a value.** `set` always needs a tier, so nothing lands in the committed or the shared file by accident:

```bash
arcanum config set next_step.auto.enhance-issue true --global
arcanum config set engine.mode native --local
arcanum config set git.remove_coauthors '["bot@example.com"]' --repo
```

`true`, `false`, numbers, `null`, `[...]` and `{...}` are parsed as JSON; anything else is stored as a string. Pass `--string` to force a string, e.g. a branch name that looks like a number. Values are checked against the key registry. A misspelt key is refused (exit `3`), so typos don't silently create dead settings. `--force` writes a key this CLI doesn't know yet, for example one added by a newer Arcanum.

**Remove a value.** `unset` takes a tier too. Removing a key that isn't there is not an error:

```bash
arcanum config unset engine.mode --local
```

**List everything.** `list` shows every key set in every tier (or in one), with a description for known keys:

```bash
arcanum config list
arcanum config list --repo
```

`arcanum config --help` lists every key arcanum knows.

## Shortcuts

The settings you change most often have shortcuts, so you don't have to remember dotted keys or pick a tier every time:

```bash
arcanum config engine docker                        # engine.mode, at the local tier
arcanum config git merge-body full                  # git.merge_body_mode, local
arcanum config git safe-branch origin/develop       # git.safe_branch, local
arcanum config next-step auto enhance-issue on      # next_step.auto.enhance-issue, local
arcanum config auto-fix-all clear-context on        # auto-fix-all.clear_context, local
arcanum config auto-fix-all finish-on-empty-queue on   # auto-fix-all.finish_on_empty_queue, local
arcanum config monitor-issues clear-context off
```

- **No value reads, a value writes.** `arcanum config engine` shows the value that wins and where it comes from, exactly like `config get engine.mode`. A write goes to the key's default tier, set in the key registry (local for all of the above); add `--global` or `--repo` to pick another one, within what the key allows. `--unset` removes the key: `arcanum config engine --unset`.
- **Same output as the generic commands.** Each shortcut prints what its `config get`/`set`/`unset` equivalent prints, `--json` included, so scripts can use either.
- **On and off.** Toggles take `on`, `off`, `true` or `false` (lowercase). `off` stores `false` rather than removing the key, so turning a setting off locally beats an `on` in your global config. If a higher tier still overrides what you just wrote, a note on stderr tells you which one.
- **`next-step auto`** with no skill lists every auto-advance you have set, and where it comes from.

**Agent emails.** `arcanum config agents email` shows, for every agent of the repo (and every agent you configured), the email it commits with and where that comes from:

```bash
arcanum config agents email                             # the overview
arcanum config agents email node                        # one agent, tier by tier
arcanum config agents email set 'you+{agent}@example.com'   # the default, {agent} = the agent name
arcanum config agents email set node node-bot@example.com   # one agent
arcanum config agents email unset node
arcanum config agents email --all-tiers                 # every agent x every tier: where each email is set, and which one wins
arcanum config agents email edit                        # fill in or clear emails interactively
```

Writes go to your global config (the harness file when it defines the key, else the shared file) unless you pass a tier flag. `(model default)` means the commit will use the model's email.

- **`--all-tiers`** shows one row for the default (`git.email`) and one per agent, with one column per tier (local, repo, global). `<- repo` marks where the email comes from, `(default: you+node@example.com)` says the agent falls back to the default pattern, and `(shadowed: global)` flags a value that is set but loses, so you never mistake a set cell for the one commits use. Outside a repo the local and repo columns show `(no target)`.
- **`edit`** shows the same table and asks, in a loop: which agent (one of those listed, or `default` for the generic pattern), the email (`-` removes it), the tier (global unless you pick another; outside a repo only global), then asks you to confirm. Press Enter at the agent question to finish. It needs a terminal; in scripts use `set`/`unset`. To add an agent that is not listed, use `arcanum config agents email set <agent> <email>`.
- **Reserved names.** `set`, `unset` and `edit` are commands here, so an agent literally named `set`, `unset` or `edit` is managed with `arcanum config get/set git.agents.<agent>` instead.

**CI checks to ignore.** `auto-fix-all ignore-checks` edits the list of checks `/auto-fix-all` ignores in this repo. The list lives in the committed repo config by default; add `--local` to keep your own list in the local tier instead, which replaces the repo one for you:

```bash
arcanum config auto-fix-all ignore-checks                  # list
arcanum config auto-fix-all ignore-checks add '^codacy'
arcanum config auto-fix-all ignore-checks remove '^codacy'
arcanum config auto-fix-all ignore-checks add '^sonar' --local   # only for you
```

The patterns are case-insensitive regular expressions, not globs: `^codacy` matches any check whose name starts with "Codacy", and `*` alone is invalid. An invalid pattern is refused and nothing is written. Put `--` before a pattern that starts with `-`.

## Setup wizard

`arcanum config setup` walks you through the settings a new user has to decide on, one question at a time:

```bash
arcanum config setup                  # every section
arcanum config setup identity flow    # only some sections
```

The sections are always asked in this order, whatever order you give them in: `identity` (your agents' commit email, then optionally one per agent), `engine`, `git` (safe branch and merge body), `flow` (auto-advance after `enhance-issue`, `discuss-issue` and `auto-plan-issue`), `split` (the default spec flow of `/arcanum-split-issue`, and whether it asks the spec-flow question) and `ci` (the CI checks `/auto-fix-all` ignores).

For each setting the wizard shows its current value and where it comes from, then asks:

- **The new value.** Enter keeps the current value and moves on. `-` removes the key. Choices are shown inline; yes/no settings take `y`/`n`, `on`/`off` or `true`/`false`. An invalid value is explained and asked again.
- **The tier.** Only the tiers the key allows are offered, and Enter picks the same default as the matching shortcut. Keys with a single tier skip this question.
- **Confirmation.** The wizard shows the exact write, `[Y/n]`, and notes when a higher tier will still override it.

Each confirmed answer is written straight away, with the same checks and lock as `config set`. For the `ci` list you add or remove one pattern at a time, then answer `d` when done.

```console
$ arcanum config setup engine

engine.mode — Script engine used to run migrated skill entrypoints
  current: native (repo)
  new value [shell/native/docker, Enter keeps, - unsets]: shell
  tier [local/repo/global] (local):
  set engine.mode = "shell" at local (/x/foo/.claude/state/arcanum-config.json)? [Y/n]

summary
  written      engine.mode    local   (unset) -> shell
```

- **It needs a terminal.** Questions go to stderr, so the wizard refuses to run (exit `2`) when stdin or stderr is not a terminal, and it does not take `--json`. For scripts, use `config set` or the shortcuts.
- **Global answers** go to the harness file when it defines the key, else the shared file. The confirmation and the summary name the file; the wizard never moves values between files.
- **Outside a repo**, or in one that hasn't run `/init-claude`, only the global settings are asked. Everything else is skipped with a note.
- **Ctrl-C or Ctrl-D** stops the wizard (exit `130`). What was already written stays written.
- **A failed write** (a lock timeout, for example) is reported and the wizard moves on. It exits with the first failure's code.
- **A summary** on stderr always ends the run: what was written (old -> new), kept, failed and not reached.

## Targeting another account or repo

- `CLAUDE_CONFIG_DIR=~/.claude-work arcanum config get git.email` targets another Claude account. The variable is used as is, like Claude Code does, so let your shell expand the `~` (don't quote it).
- `--claude-config-dir <dir>` does the same and wins over the variable. It expands a leading `~` itself.
- `--repo <path>` targets another repo instead of the current directory. A subdirectory or a worktree works too. To target a repo *and* pick its repo tier, pass both: `arcanum config get engine.mode --repo=../other --repo`.

The CLI never creates a missing Claude config dir (a global write then goes to the shared file), and it refuses to write to the repo or local tier of a repo that hasn't run `/init-claude` (exit `4`).

## Scripting with `--json`

With `--json`, stdout holds exactly one JSON object and nothing else. Warnings stay plain text on stderr, and a failure prints an error object on stderr:

```console
$ arcanum config get engine.mode --json
{"key":"engine.mode","set":true,"value":"native","source":"repo","default":"shell"}

$ arcanum config set engine.mode native --local --json 2>&1 >/dev/null
{"error":{"code":"target_unavailable","exit":4,"message":"arcanum: ...","hint":"run /init-claude in that repo"}}
```

Branch on the exit code (see the table in [`cli/README.md`](../../cli/README.md#exit-codes)). For example, `arcanum config get k --repo` exits `1` when `k` is unset, so `value=$(arcanum config get k --repo) || value=default` works.

## Troubleshooting

**Exit `4` from `self-update`: not the global install.** The `arcanum` you ran is a linked checkout, or not the copy `npm i -g` manages (see [Updating the CLI](#updating-the-cli)). Nothing was installed and no network call was made.

**A shared value shows as unset.** The CLI is older than the shared file: run `arcanum self-update`. See [Older CLIs](#older-clis).

**Exit `4`: no shared config file.** `HOME` is unset, so `~/.arcanum/config.json` cannot be located. Pass `--claude-config-dir` to write a harness file.

**Exit `5`: version skew.** The target file was migrated by a newer Arcanum than this CLI, so the CLI may not know about renamed or moved keys. Update the CLI with `arcanum self-update` (or `npm i -g arcanum-cli@latest`). If you're sure about the key, `--force` writes anyway. When a file is *behind* and has migrations pending, reads print a hint to run `/arcanum-migrate`. The harness file and the shared file are judged separately, each by its own version pointer: a write is refused only when the file it would change is newer than the CLI, and the message labels the shared one `global (shared)`.

**Exit `6`: lock timeout.** Another writer (a running skill, or another `arcanum` command) held the file's lock for longer than `--lock-timeout` (10 seconds by default). Nothing was written. Retry, or pass a longer `--lock-timeout`. If no arcanum process is running, the lock file named in the message is left over: remove it by hand.

**Exit `7`: malformed file.** The file is not valid JSON, its top level is not an object, it isn't UTF-8, or it can't be read. The CLI won't overwrite a file it can't parse, and `--force` doesn't change that. Reads still work: the broken tier is skipped with a warning. Fix or remove the file named in the message, then retry. A set can also exit `7` when a parent of the key holds a non-object (e.g. `git` is a string and you set `git.email`).

**Exit `8`: npm failed.** `self-update` could not run npm, or npm failed: npm missing from `PATH`, the registry unreachable, the package not on the configured registry, an unwritable global prefix, or an install that did not end at the expected version. The message names the cause, followed by npm's last lines. Fix it and run `arcanum self-update` again.

**Exit `130`: interrupted.** Ctrl-C stopped the command. During `self-update`, the install may be incomplete: run `arcanum self-update` again, or `npm i -g arcanum-cli@latest` if `arcanum` no longer runs.

Set `ARCANUM_DEBUG=1` to see stack traces (and, for `self-update`, npm's output on success).
