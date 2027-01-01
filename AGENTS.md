# Project Instructions

Arcanum — a collection of Claude Code skills (slash commands), reusable across projects.

## Stack

Markdown files drive every skill. There is no build step and no application runtime for the skills themselves.

A Node.js `core/` package holds the ongoing shell→native migration. It uses Yarn, Jasmine, c8, jscpd (the duplication-detection tool), and ESLint.

Skill entrypoint scripts (`<skill>/scripts/*.sh`, `arcanum/_lib/*.sh`) are migrating from bash to native Node.js, one entrypoint at a time. See [Script Engine](docs/agents/architecture/script-engine.md) for the full design.

Most entrypoints already have a native counterpart (see [Entry Point Migration Status](docs/agents/architecture/entrypoint-migration-status.md)). However, `engine.mode` defaults to `shell`, so native only runs where a repo opts in.

Existing entrypoints stay dual (shell + native). **New skills are native-only**: their logic is a `core/lib` command, reached through a thin `<skill>/scripts/*.sh` shim that calls `engine_dispatch --native-only`, with no `*_shell.sh` twin. Docker support is added later. `/arcanum-check-config` is the first one, and `/arcanum-create-issue` follows the same pattern (see [Script Engine](docs/agents/architecture/script-engine.md#native-only-entrypoints)).

## Conventions

- Each skill is a folder at the project root containing a `SKILL.md` as entrypoint (loaded when `/skill-name` is invoked) and optional auxiliary markdown files, referenced from `SKILL.md`.
- `SKILL.md` requires frontmatter with `name`, `description` and `requires` (see [Capability Check](docs/agents/architecture/overview-and-layout.md#capability-check)).
- Paths referenced in instructions (e.g. "look for file X") must be relative, never absolute. The one exception is a resolved value like `REPO_PATH`, substituted as literal text into a spawned agent's prose instructions. That agent has no shell variable of its own to resolve it (see [Repo Path Threading](docs/agents/architecture/repo-path-threading.md)).
- When an absolute path is required (e.g. inside a script), extract it into a variable instead of repeating it inline. An inlined absolute path breaks silently once a script or its caller moves, with nothing to catch it. If a variable isn't possible, escalate to the `architect` agent.
- Extract any skill logic beyond the inline threshold in [Script Preference](docs/agents/architecture/script-preference.md#allowed-inline-vs-must-extract) into scripts (instead of natural-language instructions), to make behavior deterministic and reduce token consumption. For a new skill, that logic lives in a native `core/lib` command behind a `--native-only` shim, not in a bash script.
- For skills that need user confirmation/selection, prefer the single-script pattern driving the interaction via `/dev/tty`, TTY-first with an `AskUserQuestion` fallback: when no TTY is available the script exits `4` with `FALLBACK=chat` and the skill asks the same question via `AskUserQuestion` (free-text chat yes/no stays forbidden) — see [Per-Repo Migrations](docs/agents/architecture/per-repo-migrations.md) and [Repo Path Threading](docs/agents/architecture/repo-path-threading.md).
- Name standalone shell tests `test_*.sh`. Each runs as `bash <path>` from the repo root with stdin closed, and exits `0` to pass, `77` (after printing `SKIP: <reason>`) to skip, and anything else to fail. Stub every external CLI a test reaches. There is nothing to register: [`scripts/run_shell_tests.sh`](scripts/run_shell_tests.sh) discovers the tests, and the `shell-tests` CircleCI job (`make shell-test`) runs them.

## Agents

Specialist agents are defined in `.claude/agents/`. Each has a specific scope within the repository.

| Agent | Scope |
| --- | --- |
| `architect` | Project documentation, root-level files, and decisions that span more than one agent. Coordinates the other specialists. |
| `scripter` | `<skill-name>/scripts/` and `arcanum/_lib/` — bash scripts that extract deterministic logic out of skills. |
| `skill-writer` | `SKILL.md` and auxiliary `steps/*.md` files of any skill — writes or edits skill files. |
| `skill-reviewer` | Reviews skill files (SKILL.md and step `.md` files) modified in a PR and flags any complex inline bash that should be extracted to a script. Reports violations to the architect; does not fix them. |
| `node` | `core/`'s Node.js source/config (`core/lib/`, `core/spec/`, `core/bin/`, `core/package.json`, `core/eslint.config.mjs`) — the native counterpart of scripts migrating from bash. |
| `infra` | Docker, docker-compose, and Makefile files repo-wide — e.g. `core/Dockerfile`, `core/docker-compose.yml`, the root `Makefile`'s `core-*` and `cli-*` targets — plus `.circleci/` (the `test` and `release` workflows, including the `shell-tests` job), `scripts/run_shell_tests.sh`, and the release script (`scripts/release.sh`, `scripts/release/`, `scripts/test_release_*.sh` and `scripts/release_test_fixture.sh`). |
| `client` | All of `cli/` — the user-facing `arcanum` CLI npm package (`cli/bin/arcanum`, `cli/lib/`, `cli/spec/`, `cli/scripts/build.mjs`, `cli/package.json`, `cli/eslint.config.mjs`, `cli/README.md`), plus its architecture doc and end-user guide. |
| `shared` | All of `shared/`: code consumed by both `core/` and `cli/` (`shared/lib/`, `shared/spec/`, `shared/package.json`, `shared/yarn.lock`, `shared/eslint.config.mjs`, `shared/README.md`). |
| `mod` | Top-level Claude Code mod folders — e.g. `arcanum-next-step/` (`.claude-plugin/plugin.json`, `hooks/`, `types/`, `*.test.ts`, its `README.md`). |
| `harness` | All of `adapters/<harness>/` (e.g. `adapters/claude-code/`, `adapters/pi/`): checked-in adapter manifests, harness-specific adapter code and adapter tests. Shares them with `architect` until the initial Pi.dev parity migration (#1145) is complete, and owns them alone after that. |

**Harness handoff.** Until the initial Pi.dev parity migration (#1145) is complete, `architect` also owns layout migration coordination and shares responsibility for the foundation (#1144), initial parity and the adapter files. Before and after it, `architect` owns the cross-harness schema, capability contract and cross-agent coordination, and existing specialists keep shared skill content and their current areas. See [Harness ownership and handoff](docs/agents/architecture/agent-roster-and-delegation.md#harness-ownership-and-handoff).

## Boundaries

Concrete off-limits actions for any agent working in this repo:

- **Never hand-edit an auto-generated file — if it needs to change, regenerate it instead.** `docs/agents/tag-mutations.md` and `docs/agents/architecture/entrypoint-migration-status.md` start with an HTML comment header marking them as auto-generated and naming the script that refreshes them; regenerate them via their `scripts/generate_*.sh` instead.
- **Never embed deterministic logic in skill markdown beyond a single command (optionally one `&&`/`||` chain), a call to an existing script, or reading/printing a variable.** Extract anything with loops, conditionals, multi-stage parsing pipelines, data-manipulating heredocs or process substitution, or intermediate validation/parsing variables into `<skill>/scripts/*.sh` or `arcanum/_lib/` (for a new skill: into a `core/lib` command, called through a `<skill>/scripts/*.sh` native-only shim). See [Script Preference](docs/agents/architecture/script-preference.md#allowed-inline-vs-must-extract) for the full criteria.
- **Never touch another specialist agent's owned scope directly.** Route cross-scope work through the `architect` agent instead. Bypassing the owning specialist causes scope drift and uncoordinated edits (see [Agent Roster and Architect Delegation](docs/agents/architecture/agent-roster-and-delegation.md)). If the owning specialist can't take the work, escalate to `architect`, who asks the user if needed.
- **Scope every git-mutating command explicitly to the resolved `REPO_PATH` (e.g. `git -C "$REPO_PATH" …`).** Relying on the ambient cwd is unsafe. If a command can't be scoped this way, stop and escalate to `architect`.
- **Resolve `REPO_PATH` only once, at the start of a run.** Re-deriving it from `pwd` later is unsafe: a `cd` anywhere downstream, even inside a spawned subagent, can silently redirect mutations to the wrong repo (see [Repo Path Threading](docs/agents/architecture/repo-path-threading.md)). If the resolved path looks wrong, stop and escalate to `architect`.
- **Mutate shared JSON state (e.g. the `auto-fix-all` queue) only through the write/mutate/release lock sequence.** The sequence prevents concurrent-writer corruption (see [Lock System](docs/agents/architecture/lock-system.md)). If the lock can't be acquired or the sequence can't be followed, stop and escalate to `architect`.
- **Never preapprove broad or ad hoc destructive commands.** The one exception is a narrow, fixed, low-risk script common to most specialist dispatches. Such a script is a candidate for a permission-grant allowlist entry. Agent-specific or ad hoc commands rely on the blocked-dispatch escalation path instead (see [Dispatch Permissions](docs/agents/architecture/dispatch-permissions.md)).

## Documentation

All project documentation lives under [`docs/agents/`](docs/agents/):

| File | Contents |
| --- | --- |
| [Folder Structure](docs/agents/folder-structure.md) | Top-level directory layout and the role of each folder. |
| [Architecture](docs/agents/architecture.md) | Hub linking to `docs/agents/architecture/` — arcanum's internals by topic: source layout and overview, agent roster and delegation, repo path threading, shared state and configuration, per-repo migrations, the script engine, the shared lib, script preference guidelines, dispatch permissions, the lock system, issue tags, branch bootstrap and merge conflicts, install and release, cross-skill references, and entrypoint migration status. |
| [Flow](docs/agents/flow.md) | Main runtime flow of the application. |
| [Plans](docs/agents/plans/) | Implementation plans for ongoing or upcoming features. |
| [Issues](docs/agents/issues/) | Detailed specs for open issues. |
| [Specs](docs/agents/specs.md) | Index of every spec in `docs/agents/specs/`: forward-looking designs that guide future work, not yet implemented. |

### Issues (`docs/agents/issues/`)

Each file documents an issue in detail. Naming convention:

```text
docs/agents/issues/<issue_id>_<issue_name>.md
```

Example: `docs/agents/issues/5_release_docker_image.md` for issue #5.

### Plans (`docs/agents/plans/`)

Each plan is a directory named after the issue ID and topic, containing one or more related files:

```text
docs/agents/plans/<issue_id>_<topic>/<related_files>.md
```

Example: `docs/agents/plans/12_add-auth/plan.md` for issue #12.

### Specs (`docs/agents/specs/`)

Forward-looking designs that guide future work but are not implemented yet. Unlike issues and plans, a spec is not tied to one issue: it records the agreed direction, prerequisites, and open points for a later change. Naming convention (kebab-case topic):

```text
docs/agents/specs/<topic>.md
```

Example: `docs/agents/specs/shell-engine-removal.md`.

A large spec may be split into an index file plus parts, in a folder named after the topic:

```text
docs/agents/specs/<topic>.md          # index: status, goal, decisions, links to each part
docs/agents/specs/<topic>/<part>.md   # one file per part
```

Every spec is listed in [`docs/agents/specs.md`](docs/agents/specs.md), the permanent specs index. Add an entry there when you create a spec, and remove it when the spec is removed.

## Commit Attribution

Commit co-author trailers follow arcanum's resolved `git.omit_model_coauthor` and `git.remove_coauthors` config (check them with `/arcanum-check-config`); this overrides Claude Code's own attribution reminder for every commit, including ones written by hand.
