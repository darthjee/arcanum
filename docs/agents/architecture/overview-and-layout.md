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

Each harness has a checked-in manifest at `adapters/<harness>/adapter.json` (`claude-code` and `pi` today), owned by the `harness` specialist. It is source data, not install state, and skills are not yet moved or changed by it.

The version-1 schema, the capability vocabulary and the validator live in `core/lib/utils/adapter/`, as code with no runtime dependency. One schema serves every harness.

- **Top-level fields (all required):** `schemaVersion` (`1`), `harness` (equal to the folder name, matching `^[a-z0-9]+(-[a-z0-9]+)*$`), `adapterVersion`, `harnessVersion` (`min`, `exactForConformance`; all three versions are `X.Y.Z`), `discovery` (`skillRoot`, `canonicalSource`; relative paths, not checked for existence) and `capabilities`.
- **Capabilities:** all 18 identifiers of the vocabulary, each with a `status` (`native`: the host provides it; `emulated`: an adapter or script preserves it; `unsupported`: unavailable), a non-empty `mechanism` (for `unsupported`, the reason and remediation) and a non-empty `proof`.
- **Failures:** a missing or unreadable file, invalid JSON, an unknown `schemaVersion`, a schema violation, an unknown capability identifier or an unknown field fails with a diagnostic naming the manifest path and the offending field, before skill discovery. Nothing calls the validator yet.
