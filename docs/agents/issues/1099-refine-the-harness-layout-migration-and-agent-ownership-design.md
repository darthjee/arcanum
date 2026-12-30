# Issue: Refine The Harness Layout Migration And Agent Ownership Design

**Spec hub:** [docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)

## Description

Refine the multi-harness design hub for #1092 so the later implementation split has a concrete repository layout, migration contract, and ownership boundary. The hub is the source of truth; this issue resolves its layout and ownership open points, while implementation-specific capability conformance details remain with #1093/#1094.

## Problem

The hub establishes one canonical skill source and thin harness adapters, but the exact top-level location of shared skills and the handling of existing installations and user-owned conflicts need to be explicit. Ownership and sequencing also need to guarantee that the `harness` specialist exists before the foundation Epic depends on it. Without these decisions, implementation could duplicate skill bodies, overwrite user files, or leave adapter ownership ambiguous.

## Expected Behavior

The hub specifies:

- A canonical `skills/<skill-name>/` tree for shared, harness-neutral skill content, with harness-specific manifests, adapters, and tests under `adapters/<harness>/` (initially Claude Code and Pi.dev). Existing unrelated top-level areas remain in place; runtime copies or transformations of canonical skill bodies are not introduced.
- Ownership: the architect owns the cross-harness layout conventions and shared contract; existing content specialists retain skill-content ownership by type; the new `harness` specialist owns `adapters/` and harness-specific implementation after handoff. The architect coordinates layout migration and cross-agent work through foundation completion.
- Safe migration for fresh installs and existing Claude Code, git-clone, and Pi.dev installations. Updates are idempotent; recognized Arcanum-owned paths may be migrated/removed, but user-owned and unrelated files are preserved. Conflicts are reported, left untouched, and block the affected migration with an actionable recovery path; retry is safe after resolution.
- The migration is installation-level by default. A per-repository migration is added only if a repo-local config change proves necessary.
- Implementation split ordering: create the `harness` agent issue first, record ownership in the roster and agent definition, then create the foundation Epic with an explicit dependency on agent creation.
- A complete Fold map and verification expectations for fresh installs, supported upgrades, repeated/interrupted updates, conflict cases, and preservation of existing behavior. Keep the hub `Drafting` during refinement and set it to `Ready` only when this issue's acceptance criteria are met.

## Solution

Update the hub's layout, migration, ownership, implementation-order, and Fold map sections with the decisions above. Prefer a dedicated canonical `skills/` boundary over leaving skills at repository root because it makes the harness-neutral source explicit; prefer it over harness-specific skill copies because copies drift. Keep the shared adapter schema and capability contract cross-harness, outside individual adapter directories. Preserve least privilege and current Claude Code behavior; use deterministic, explicit-path migration logic and the project's TTY-first structured-choice fallback wherever a user decision is required.

Verify one canonical body per skill, adapter-only harness-specific state, repeatable upgrades, safe recovery from interruption/conflict, and no loss of unrelated or user-owned files. A capability-by-capability conformance matrix and harness-specific smoke-test proof remain in the downstream planning work, not as unresolved layout decisions here.

## Benefits

The resulting hub gives implementation agents an unambiguous source tree, non-destructive migration rules, and a clear ownership handoff. It reduces the risk of duplicated or drifting skill content and makes the foundation Epic safely actionable without prematurely expanding this issue into implementation-specific conformance work.
