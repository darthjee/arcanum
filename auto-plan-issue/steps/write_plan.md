# Write the Plan File(s)

Write all plan content in English, regardless of the language used in the issue. Save everything inside `PLAN_DIR` (resolved in Step 1). Never ask for confirmation — this skill is fully autonomous.

## Record the spec

Applies to every case below, and only when [run.md](run.md)'s "Resolve the spec" sub-step read a spec (`STATE=ready`). The plan must carry the spec and the revision it was built from, so implementation can check that the spec has not changed since planning.

- Run `../arcanum/_lib/spec_drift.sh "$REPO_PATH" --stamp <hub path>` (resolved relative to the `auto-plan-issue` skill folder; `<hub path>` is the repo-relative hub path, such as `docs/agents/specs/<topic>/specs.md` or `docs/agents/specs/<topic>.md`). Run it after any restore, so it hashes the spec files as they are on disk. It prints `REVISION=` and `SPEC_LINE=`.
  - If the stamp call exits `1`, **fail with** `write plan` and its stderr, with `--issue <id>` (see [run.md](run.md)'s Failed exits). It cannot happen after a `ready` resolve unless the spec changed during the run.
- In `## Context` of the file that holds it (and in `## Overview` of `plan.md` for a split plan or a Case A2 pointer), and in each agent file that carries spec lines, add these lines, each starting at column 0:
  1. The `SPEC_LINE=` value (everything after `SPEC_LINE=`), copied verbatim. It is the whole `Spec:` line. Never compose, retype or rewrite it or its link.
  2. ``Spec revision: `<REVISION>` ``, where `<REVISION>` is the `REVISION=` value. Never compute or edit the hash by hand.
  3. "The spec wins on technical detail; the issue on scope."
- The `Spec:` link is repo-relative and never contains `../`. The plan-relative rule of the "Relies on:" lines below never applies to the `Spec:` line.
- For each step (inline under `## Implementation Steps`, or in its step file), name the hub or part sections it relies on, for example "Relies on: [dialogue.md](../../specs/<slug>/dialogue.md#precedence-rule)". Use paths relative to the file that holds the line (this applies to "Relies on:" lines only, never to the `Spec:` line).
- In `## Notes`, add every `WARNING=` line the resolver printed. When the run was planned under `SPEC_PROCEED=true`, add the line "planned without the declared spec at `<path>` by user choice in discuss-issue" instead of a `Spec:` line.

With no spec (`STATE=none`) add nothing. The templates below show these lines as `<Spec lines, only when a spec was read>`.

## Splitting into step files (applies to every case below)

**Step file naming**: `<agent-name>/<NN>-<slug>.md` — a two-digit zero-padded step number plus a short descriptive slug (e.g. `backend/01-add-users-endpoint.md`). Case A1 (no owner) uses `plan/<NN>-<slug>.md` instead, rooted at `plan.md` in the same way.

**Split threshold**: after drafting an agent's (or, for Case A1, the whole plan's) steps, count them.

- **1–2 steps**: keep them inline under `## Implementation Steps` in the single file — no subfolder, no separate step files. This is today's shape, unchanged.
- **3 or more steps**: move the steps out into per-step files, and turn the file that would have held them into an index instead. See "Index and step-file shape" below.

### Index and step-file shape (only when the >2-steps threshold applies)

The index file (`plan.md` for Case A1, `<agent-name>.md` for Case A2/B) keeps everything it normally has (`Main plan:` link where applicable, `## Shared contracts` for Case B) but replaces `## Implementation Steps` with `## Steps`: an ordered list of links, one per step, in execution order:

```markdown
## Steps

- [01 — Add endpoint](<agent-name>/01-add-endpoint.md)
- [02 — Add validation](<agent-name>/02-add-validation.md)
```

(For Case A1, links point at `plan/01-add-endpoint.md` etc. instead.)

`## CI Checks` and `## Notes` stay in the index, scoped to the whole plan/agent — not duplicated per step.

Each step file, `<agent-name>/<NN>-<slug>.md` (or `plan/<NN>-<slug>.md` for Case A1), is self-contained:

```markdown
# <Name>
<Description of what to do and why>
<Relies on: the spec sections this step needs, only when a spec was read>

## Files to Change
- `path/to/file.ext` — <what changes and why>
```

No `### Step N` heading inside the step file — the filename and the index link already convey the ordering and name, so the file's main content starts directly at a top-level `# <Name>` heading. `## Files to Change` here is scoped only to that specific step: pull the subset of the agent's (or plan's) overall file list relevant to this step, not the full list.

## Case A — AGENT_SPLIT=false

`AGENT_SPLIT=false` covers two distinct scenarios from `determine_agents.md`'s "Decide which candidate agents have work" section, and they produce different file shapes:

### Case A1 — no owner (genuinely cross-cutting)

None of the candidate agents have work, or no agents are configured at all. Write a single `plan.md` when it has 2 or fewer steps:

```markdown
# Plan: <Issue Title>

Issue: [<id>_<slug>.md](../issues/<id>_<slug>.md)

## Overview
<Brief description of what this plan covers>

## Context
<Relevant background from the issue description>
<Spec lines, only when a spec was read>

## Implementation Steps

### Step 1 — <Name>
<Description of what to do and why>
<Relies on: the spec sections this step needs, only when a spec was read>

### Step 2 — <Name>
<Description of what to do and why>

## Files to Change
- `path/to/file.ext` — <what changes and why>

## CI Checks
<Only if a CI config was found in Step 2. Otherwise omit this section entirely.>
- `<folder>`: `<local command>` (CI job: `<job name>`)

## Notes
- <Any caveats, risks, open questions, or unknowns>
- <Resolver warnings and the "planned without the spec" line, when they apply>
```

When it has more than 2 steps, apply the "Splitting into step files" rules above, rooted at `plan.md` and `plan/<NN>-<slug>.md`:

```markdown
# Plan: <Issue Title>

Issue: [<id>_<slug>.md](../issues/<id>_<slug>.md)

## Overview
<Brief description of what this plan covers>

## Context
<Relevant background from the issue description>
<Spec lines, only when a spec was read>

## Steps

- [01 — Add endpoint](plan/01-add-endpoint.md)
- [02 — Add validation](plan/02-add-validation.md)
- [03 — Wire up UI](plan/03-wire-up-ui.md)

## CI Checks
<Only if a CI config was found in Step 2. Otherwise omit this section entirely.>
- `<folder>`: `<local command>` (CI job: `<job name>`)

## Notes
- <Any caveats, risks, open questions, or unknowns>
- <Resolver warnings and the "planned without the spec" line, when they apply>
```

Each `plan/<NN>-<slug>.md` follows the step-file shape above (`# <Name>` + description + scoped `## Files to Change`).

If the plan is genuinely large for reasons other than step count (e.g. it needs multiple independent topic files), you may still split it into multiple files inside `PLAN_DIR` (e.g. `plan.md`, `plan_api.md`) with `plan.md` acting as the index — same judgment call as in `plan-issue`. This is independent of both the step split above and the agent split in Case B.

### Case A2 — single owner

Exactly one candidate agent has work (`determine_agents.md` recorded `SINGLE_OWNER=<agent-name>`). Write the plan content into `<agent-name>.md`, using the same body shape as Case A1's `plan.md` (`## Overview`, `## Context`, plus either `## Implementation Steps` inline or `## Steps` + step files per the split threshold above, `## Files to Change` or per-step `## Files to Change`, optional `## CI Checks`, `## Notes`), and write a minimal pointer `plan.md` instead of the full content:

```markdown
# Plan: <Issue Title>

Issue: [<id>_<slug>.md](../issues/<id>_<slug>.md)

## Overview
<Brief description of what this plan covers>
<Spec lines, only when a spec was read>

See [<agent-name>.md](<agent-name>.md) for the full plan.
```

This preserves the owner's name on disk — `list_plan_agents.sh` picks up `<agent-name>.md` the same way it does for a Case B file — without the overhead of a `## Shared contracts` section, since there is nothing to share with zero other involved agents. When `<agent-name>.md` itself splits its steps (more than 2), its step files live under `<agent-name>/<NN>-<slug>.md`, discoverable via `list_plan_steps.sh <plan_dir> <agent-name>`.

## Case B — AGENT_SPLIT=true

Write one file per involved agent, named `<agent-name>.md` (the same `name` reported by `list_agents.sh`), plus an overview `plan.md`.

### `plan.md` — overview/index

```markdown
# Plan: <Issue Title>

Issue: [<id>_<slug>.md](../issues/<id>_<slug>.md)

## Overview
<approach: what will be built and why, in 2-4 sentences>
<Spec lines, only when a spec was read>

## Agents involved

- [<agent-name>](<agent-name>.md)
- [<agent-name>](<agent-name>.md)
<one line per involved agent, in the order they have work, omit agents with no work>

## Shared contracts

<The contracts identified in Step 3 — be precise: field names, types, nullable flags, example values, or whatever interface crosses the boundary between these specific agents.>
```

### `<agent-name>.md` — one per involved agent, 2 or fewer steps

```markdown
# <Agent Name> Plan: <Issue Title>

Main plan: [plan.md](plan.md)

## Shared contracts

<copy only the part of Step 3's contracts relevant to this agent — what it must
produce and/or what it can rely on other agents producing.>

<Spec lines, only when a spec was read>

## Implementation Steps

### Step 1 — <Name>
<Description of what to do and why, scoped to this agent>
<Relies on: the spec sections this step needs, only when a spec was read>

### Step 2 — <Name>
<Description of what to do and why, scoped to this agent>

## Files to Change
- `path/to/file.ext` — <what changes and why>

## CI Checks
<Only if applicable to this agent's files. Otherwise omit.>
- `<folder>`: `<local command>` (CI job: `<job name>`)

## Notes
- <Any caveats, risks, open questions, or unknowns scoped to this agent>
- <Resolver warnings and the "planned without the spec" line, when they apply>
```

### `<agent-name>.md` — one per involved agent, more than 2 steps

When an agent's plan has more than 2 steps, apply the "Splitting into step files" rules above: `<agent-name>.md` becomes an index with `## Steps` instead of `## Implementation Steps`, and each step moves to `<agent-name>/<NN>-<slug>.md`.

```markdown
# <Agent Name> Plan: <Issue Title>

Main plan: [plan.md](plan.md)

## Shared contracts

<copy only the part of Step 3's contracts relevant to this agent — what it must
produce and/or what it can rely on other agents producing.>

<Spec lines, only when a spec was read>

## Steps

- [01 — Add endpoint](<agent-name>/01-add-endpoint.md)
- [02 — Add validation](<agent-name>/02-add-validation.md)
- [03 — Wire up UI](<agent-name>/03-wire-up-ui.md)

## CI Checks
<Only if applicable to this agent's files. Otherwise omit.>
- `<folder>`: `<local command>` (CI job: `<job name>`)

## Notes
- <Any caveats, risks, open questions, or unknowns scoped to this agent>
- <Resolver warnings and the "planned without the spec" line, when they apply>
```

Each `<agent-name>/<NN>-<slug>.md` follows the step-file shape above (`# <Name>` + description scoped to this agent + scoped `## Files to Change`), discoverable via `list_plan_steps.sh <plan_dir> <agent-name>` (`auto-fix-issue/scripts/list_plan_steps.sh`).

## After writing

The files are complete once saved to disk under `PLAN_DIR`. Do not present an overview or ask "Does this approach look correct?" — proceed directly to Step 5 (commit) in the SKILL.md.
