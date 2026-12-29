# Plan: Validate spec hub paths before committing generated plans

Issue: [1101-validate-spec-hub-paths-before-committing-generated-plans.md](../issues/1101-validate-spec-hub-paths-before-committing-generated-plans.md)

## Overview
Add fail-fast validation to the plan commit boundary so malformed `Spec:` hub declarations are rejected before git staging or commits. Preserve existing drift/preflight behavior for stale or missing specs after planning.

## Agents involved

- [node](node.md)
- [scripter](scripter.md)
- [skill-writer](skill-writer.md)

## Shared contracts

- Use `SpecHubPointer` as the only canonical validator for hub shape and allowlist rules.
- The effective plan declaration is resolved by the same first-match convention as `SpecDrift`: read `plan.md`, then sorted top-level `*.md` candidates, and use the first column-zero `Spec:` link.
- Both shell and native commit implementations must reject invalid declarations before `git add`, `git commit`, or `git push`, with an actionable error naming `docs/agents/specs/<topic>.md` or `docs/agents/specs/<topic>/specs.md`.
- No declaration remains valid; it is handled by existing no-spec/drift behavior rather than by this commit-boundary guard.
