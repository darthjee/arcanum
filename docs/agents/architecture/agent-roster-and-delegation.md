# Agent Roster and Architect Delegation

## Agent Roster

Specialist agents are defined in `.claude/agents/`. The architect coordinates them; each specialist owns a clearly bounded scope.

| Agent | Scope | When the architect dispatches it |
| --- | --- | --- |
| `scripter` | `<skill-name>/scripts/` and `arcanum/_lib/` — writes and edits bash scripts | Whenever a skill needs deterministic logic extracted into a new or updated script |
| `skill-writer` | `SKILL.md` and auxiliary `steps/*.md` files of any skill — writes and edits skill files | Whenever a skill's `SKILL.md` or step files need to be created or edited |
| `skill-reviewer` | Reads skill files (SKILL.md + step `.md` files) changed in a PR and reports complex inline bash that violates the script-extraction rule, plus any call to a `/dev/tty`-owning script missing its exit-`4` `AskUserQuestion` fallback | During PR review, after implementation, to validate that no complex logic was left inline |
| `node` | `core/`'s Node.js source/config (`core/lib/`, `core/spec/`, `core/bin/`, `core/package.json`, `core/eslint.config.mjs`) — the native counterpart of scripts migrating from bash, per [Script Engine](script-engine.md) | Whenever a migrated entrypoint's native implementation, its spec, or `core/`'s own tooling config needs to be written or edited |
| `infra` | Docker, docker-compose, and Makefile files repo-wide (e.g. `core/Dockerfile`, `core/docker-compose.yml`, the root `Makefile`'s `core-*` and `cli-*` targets), plus `.circleci/` (the `test` and `release` workflows, including the `cli`, Node 22.13 floor and `publish-cli` jobs, `scripts/publish_cli_package.sh` and the npm trusted-publisher setup), the `shell-tests` job and its runner `scripts/run_shell_tests.sh`, and the release script (`scripts/release.sh`, `scripts/release/`, `scripts/test_release_*.sh` and `scripts/release_test_fixture.sh`) | Whenever the `core/` test image, a build/run target, a CI job or workflow, or the release script needs to be created or edited |
| `client` | All of `cli/` — the user-facing `arcanum` CLI npm package (`cli/bin/arcanum`, `cli/lib/`, `cli/spec/`, `cli/scripts/build.mjs`, `cli/package.json`, `cli/eslint.config.mjs`, `cli/README.md`) — plus the CLI's architecture doc and end-user guide | Whenever the CLI's source, specs, build or package manifest need to be written or edited |
| `shared` | All of `shared/` — code consumed by both `core/` and `cli/` (`shared/lib/`, `shared/spec/`, `shared/package.json`, `shared/yarn.lock`, `shared/eslint.config.mjs`, `shared/README.md`); see [Shared Lib](shared-lib.md) | Whenever code under `shared/` (the lib consumed by both `core/` and `cli/`), its specs or its tooling config need to be written or edited |
| `mod` | Top-level Claude Code mod folders — e.g. `arcanum-next-step/` (`.claude-plugin/plugin.json`, `hooks/hooks.json`, `hooks/register.ts`, `types/index.d.ts`, `*.test.ts`, its `README.md`) — TypeScript hooks modules running in Claude Code's own environment | Whenever a mod's hooks, types, tests, manifest or README need to be written or edited |
| `harness` | All of `adapters/<harness>/` (e.g. `adapters/claude-code/`, `adapters/pi/`): checked-in adapter manifests, harness-specific adapter code and adapter tests. Shares them with `architect` until the initial Pi.dev parity migration (#1145) is complete, and owns them alone after that | Whenever a harness adapter manifest, harness-specific adapter code or an adapter test needs to be written or edited |

### Harness ownership and handoff

`harness` implements the harness-specific side of the [multi-harness spec](../specs/port-arcanum-to-multiple-agent-harnesses/specs.md). The handoff happens when the initial Pi.dev parity migration (#1145, including any sub-issues it is split into) is complete.

| Owner | Before handoff | After handoff |
| --- | --- | --- |
| `harness` | Writes `adapters/<harness>/` manifests, harness-specific adapter code and adapter tests, sharing responsibility with `architect` | Sole owner of those files |
| `architect` | Cross-harness schema, capability contract, layout migration coordination, shared responsibility for the multi-harness foundation (#1144) and initial Pi.dev parity (#1145) | Cross-harness schema, capability contract and cross-agent coordination |
| Existing specialists | Shared skill content and their current project areas | Unchanged |

Cross-harness files not specific to one harness stay with `architect`. `.circleci/`, Makefile and Docker changes needed to run adapter tests stay with `infra`. `core/`, `shared/`, `cli/`, top-level mod folders and `SKILL.md` files stay with their current owners, even when the work is motivated by a harness.

**Native-only skills** (every new skill, see [Script Engine](script-engine.md#native-only-entrypoints)) split ownership three ways: `node` owns the `core/lib` command and its specs (a routing spec through the real shim, no parity spec), `scripter` owns the thin `<skill>/scripts/*.sh` shim calling `engine_dispatch --native-only`, and `skill-writer` owns `SKILL.md`.

**The shared config surface — ownership by folder:** the CLI bundles the shared config surface (`ConfigChain`, `RepoConfig`, `RepoConfigWriter`, `KeyRegistry`, `keys.json`, `Lock`, `RepoPath`, ...), and whoever owns the folder it lives in owns it. It lives in `shared/lib`, so `shared` owns it: `node` and `client` request changes through the architect, and `shared` never edits `core/` or `cli/`. A PR changing a shared-surface file keeps core's parity tests and the CLI specs green in the same PR, with the plan split across `shared` and the consumers' owners. **The `keys.json` exception:** `shared` owns `keys.json`, `KeyRegistry.js` and its schema, but any agent may add, edit or remove an entry for a config key its own change introduces. See [Shared Lib → Ownership](shared-lib.md#ownership).

**The CLI's boundaries.** `client` owns `cli/` and never edits `core/` or `shared/`; `node` never edits `cli/`. `client` has `Read, Edit, Write, Bash` and no `Agent` tool, so it delegates through the architect: shared-surface changes go to `shared`, and CI, Docker and Makefile needs go to `infra`. A PR changing a shared-surface file keeps the CLI specs green in the same PR, and the planner (`plan-issue` / `auto-plan-issue`) splits such a plan across `shared` and the owners of the consumers it affects (`node`, `client`), with the usual per-agent split. `client`'s own working conventions live in `.claude/agents/client.md`.

**Commit identities.** Each agent commits with the email `git.agents.<agent>` resolves to (see [Shared State & Configuration → The global config tier](shared-state-and-configuration.md#the-global-config-tier)). This repo's `.claude/configuration/arcanum-repo-config.json` is shared with other contributors, so a new agent reuses an existing persona alias rather than adding one: `node` reuses `+backend` (with `scripter`), `client` reuses `+frontend` (with `skill-writer`), and `harness` reuses `+backend` (with `node` and `scripter`).

`skill-reviewer` is a **read-only** agent: it never commits, never fixes violations — it only reports findings. The architect decides what to do (usually: dispatch `scripter` to extract the flagged logic, or `skill-writer` to rewrite the surrounding skill text).

## Architect Delegation

A skill that's meant to run autonomously, with no user interaction (the `auto-*` family is the current example), should not just narrate "you are acting as the architect" and execute its own steps inline in whichever context invoked it — that context might be the general/coordinator context (a human typing the slash command directly, or a `/loop` re-entry), which then carries that reasoning forward across unrelated turns. Instead, split the skill into two layers:

- **`SKILL.md` (coordinator layer)** — thin. Parses arguments, resolves `REPO_PATH="$(pwd)"` (the one moment the target project's root can be trusted from ambient cwd — see [Repo Path Threading](repo-path-threading.md)), then spawns a real subagent:

  > Agent(subagent_type: "architect", prompt: "Read steps/run.md (resolved relative to the `<skill-name>` skill folder) and follow it. ARGUMENTS: `<raw skill arguments>` REPO_PATH: <resolved_path>")

  Waits for it, then relays its final report verbatim. Keep in the coordinator only what the `architect` agent's tool set (`Read, Edit, Write, Bash, Agent` — no `ScheduleWakeup`, no `AskUserQuestion`) genuinely cannot do itself — e.g. `auto-fix-all`'s `ScheduleWakeup`-based context clearing between issues, or `auto-resolve-issue`'s user-facing questions (a PR closed without merging, a blocked dispatch, or a stuck or timed-out CI wait; `auto-fix-all` asks none of them and flags the issue `Needs Input` instead).
- **`steps/run.md` (architect layer)** — the actual step-by-step instructions (what used to be the `SKILL.md` body). This is what the spawned `architect` agent reads and follows. It parses `REPO_PATH` out of its own invocation prompt and threads it through every script call it makes.

When one of these skills is invoked **from inside another** (e.g. `auto-fix-all` running `auto-new-issue`'s logic as part of processing one issue), the caller is already running as an `architect` agent — it reads the callee's `steps/run.md` directly and follows it, without spawning a second nested `Agent(architect)`. Only the outermost, human/coordinator-facing invocation spawns the subagent. `REPO_PATH` is carried forward unchanged into that direct read too — never re-resolved from `pwd` partway through a run, since a nested step's ambient cwd can no longer be trusted (see [Repo Path Threading](repo-path-threading.md)).

## Plan Dispatch: Single-Owner vs. No-Owner Routing

Separately from the auto-* subagent-spawning pattern above, `auto-fix-issue/steps/run.md` Step 3 (`list_plan_agents.sh`) has its own delegation rule: **no per-agent plan file found means no specialist owns any of the work** — not merely "the plan wasn't split across multiple agents." Those are different conditions, and conflating them used to make `architect` implement plans that actually belonged to a single specialist (see issue #182).

`auto-plan-issue/steps/determine_agents.md`'s "exactly one candidate agent has work" branch now records that single owner as its own `<agent-name>.md` file (`write_plan.md`'s Case A2), instead of folding it into an anonymous `plan.md`. `list_plan_agents.sh` then finds that file and `auto-fix-issue/steps/run.md` dispatches it exactly like any other multi-agent split entry. `dispatch_agents.md`'s "implement it yourself, as `architect`" fallback is reached only when `list_plan_agents.sh` finds nothing at all — genuinely unowned, cross-cutting work such as `docs/agents/**`, root files, or decisions spanning multiple agents — never for work that belongs to a specific specialist.
