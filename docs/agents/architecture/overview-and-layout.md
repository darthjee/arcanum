# Overview and Source Code Layout

## Overview

This repository has no application architecture in the traditional sense — there's no running process, no runtime layers. Each skill is a set of markdown instructions that Claude Code loads and interprets when the user invokes `/skill-name`. That's still true for the skills themselves; deterministic logic within a skill, however, is migrating per-entrypoint from bash scripts to a native Node.js runtime layer under `core/` — see [Script Engine](script-engine.md) for the design (not yet implemented as of this writing). Code that both `core/` and the `arcanum` CLI (`cli/`) need, such as the config surface, lives in the root `shared/` lib (see [Shared Lib](shared-lib.md)).

## Source Code Layout

Each skill lives in its own folder at the repository root:

```text
skill-name/
├── SKILL.md          ← entry point, loaded when /skill-name is invoked
├── step-one.md        ← auxiliary instructions, referenced from SKILL.md
└── step-two.md
```

- `SKILL.md` requires a frontmatter with `name` and `description`.
- Simpler skills may have just `SKILL.md`, with no auxiliary files.
- More complex skills split the flow across multiple markdown files (e.g. one per scenario or per step), referenced via relative links from `SKILL.md`.

All logic shared between skills lives in `arcanum/_lib/` (formerly `_lib/` at the root — moved inside `arcanum/` so the release zip, described below, is self-contained). Skill scripts reference this folder as `../../arcanum/_lib/...`, relative to the skill's own `<skill>/scripts/` folder.

## Harness Adapter Manifests

Each harness has a checked-in manifest at `adapters/<harness>/adapter.json` (`claude-code` and `pi` today), owned by the `harness` specialist. It is source data, not install state, and skills are not yet moved by it.

The version-1 schema, the capability vocabulary and the validator live in `core/lib/utils/adapter/`, as code with no runtime dependency. One schema serves every harness.

- **Top-level fields (all required):** `schemaVersion` (`1`), `harness` (equal to the folder name, matching `^[a-z0-9]+(-[a-z0-9]+)*$`), `adapterVersion`, `harnessVersion` (`min`, `exactForConformance`; all three versions are `X.Y.Z`), `discovery` (`skillRoot`, `canonicalSource`; relative paths, not checked for existence) and `capabilities`.
- **Capabilities:** all 18 identifiers of the vocabulary, each with a `status` (`native`: the host provides it; `emulated`: an adapter or script preserves it; `unsupported`: unavailable), a non-empty `mechanism` (for `unsupported`, the reason and remediation) and a non-empty `proof`.
- **Failures:** a missing or unreadable file, invalid JSON, an unknown `schemaVersion`, a schema violation, an unknown capability identifier or an unknown field fails with a diagnostic naming the manifest path and the offending field, before skill discovery. The [capability check](#capability-check) loads every manifest through this validator.

## Capability Check

Every canonical `SKILL.md` declares the capabilities it needs, and each step that depends on a host primitive checks them before acting. Skill prose never branches on harness names.

**Declarations.** The frontmatter has a `requires` block list of capability ids (mandatory) and an optional `alternatives` map from a name to an ordered block list of ids. An alternative key must not be a capability id. Alternatives are listed in the order the flow tries them:

| Alternative | Order |
| --- | --- |
| `user.choice` | `tty.prompt`, `user.structured_choice` |
| `context.restart` | `context.handoff`, `unattended.reentry` |
| `context.reset` | `context.clear`, `unattended.reentry` |

**The command.** `capability-check` is native-only (`core/lib/commands/shared/CapabilityCheck.js`), reached through its shim:

```bash
arcanum/_lib/capability_check.sh <repo_path> <skill_name> <name>...
```

A name is an entry of the skill's `requires` or a key of its `alternatives`. The manifest, the proof records and `SKILL.md` are read from the arcanum install root, never from the target repository. The harness comes from `ARCANUM_HARNESS` (`claude-code` when unset), which the shim forwards.

**Proofs.** A `native` capability is available. An `emulated` one is available only when its `proof` id is listed in `adapters/<harness>/proofs.json`, a JSON list of strings. A missing file proves nothing and a malformed one is an error. The Claude Code entries are the shipped baseline, not yet backed by behavioral tests.

**Output.** `SKILL=` and `HARNESS=`, then per name `NAME=`, `STATUS=available|blocked` and `CAPABILITY=`. A blocked result adds `REASON=` (`undeclared`, `missing`, `unsupported` or `unproven`), `MECHANISM=` and `DIAGNOSTIC=` for each capability tried. Every name is evaluated. Exit `0` when all are available, `3` when any is blocked, `1` on an error.

**In skill steps.** A call names the skill that owns the step file it is written in. On a non-zero exit only that step does not run: the skill relays the diagnostic and takes the step's existing failure path, without prompting in an unattended run. Only host-primitive steps are checked (subagents, handoff and clearing, user choices and prompts, permissions, unattended loops). A spec validates every checked-in declaration and call, and that none is blocked on `claude-code`.

**Node requirement.** A check that cannot run blocks the step, including when Node is unavailable. These steps needed no Node before under `engine.mode=shell` and now do:

- `arcanum-migrate`: running the migrations.
- `arcanum-update`: the CLI question.
- `auto-new-issue`: the spawn, for title-only runs.
- `auto-rewrite-issue`: the spawn, for an empty queue.
- `auto-monitor-pr` and `auto-monitor-issue-pr`: rescheduling.
- `monitor-issues`: context clearing.
- `init-claude`: writing permission grants.
