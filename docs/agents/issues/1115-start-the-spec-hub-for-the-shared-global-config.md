# Issue: Start the spec hub for the shared global config

## Description
#1110 needs a spec for the shared global configuration fallback, but its planning step cannot proceed while the declared spec hub does not exist. Issue #1115 creates the initial, intentionally incomplete hub and outlines needed for that spec pipeline.

## Problem
A generation issue that points to a new spec is blocked before planning because the spec resolver reports the declared hub as missing. The repository currently has no starting hub for `harness-neutral-global-config`, so #1110 cannot advance into planning and later fill in the detailed specification.

## Expected Behavior
The repository contains a drafting spec hub for the shared `~/.arcanum/config.json` fallback, with metadata, a goal and scope summary, four outline parts, and a fold map. The specs index links to the hub, while the detailed specification remains out of scope.

## Solution
- Create `docs/agents/specs/harness-neutral-global-config/specs.md` as the hub.
- Set `Origin` to `#1109`, `Folded by` to `#1114`, and `Status` to `Drafting`.
- Summarize the goal, scope, and key decisions derived from #1109.
- Link and create short outlines for `resolution.md`, `writes.md`, `cli.md`, and `runtime.md`.
- Add a complete `## Fold map` mapping each part and hub section to a `docs/agents` destination or `drop`.
- Add the hub row to `docs/agents/specs.md`.
- Do not write the detailed specification or change the planning exemption; those belong to separate issues.

## Benefits
This unblocks #1110 planning flow and establishes the canonical location where the detailed harness-neutral global configuration specification can be developed.
