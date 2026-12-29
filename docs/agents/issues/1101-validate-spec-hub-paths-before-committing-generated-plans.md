# Issue: Validate spec hub paths before committing generated plans

## Description
A malformed `Spec:` declaration in a generated implementation plan can be committed even though the spec pipeline only accepts canonical repository-relative hub paths. This bug affects split plans and single-owner plans when plan generation emits a plan-file-relative link such as `../../specs/...`.

## Problem
The plan commit boundary currently stages and commits plan files without validating their `Spec:` hub declaration. Spec drift or preflight discovers the invalid path later, after planning has committed the issue on its Ready path, making the failure too late and the recovery less actionable.

## Expected Behavior
Before any plan file is staged or committed, validate the effective `Spec:` declaration in the plan directory using the same canonical hub rules as spec resolution. Invalid declarations must fail before git staging or commit with an actionable message naming the required repository-relative forms: `docs/agents/specs/<topic>.md` or `docs/agents/specs/<topic>/specs.md`. Valid declarations, and plans with no declaration for issues with no spec, must remain accepted.

## Solution
Reuse `SpecHubPointer` and `SpecDrift` semantics as the shared source of truth. Inspect `plan.md` first and then the candidate top-level plan files using the existing split/single-owner conventions, validate the first effective declaration, and reject it before any git operation. Add unit and engine-dispatch coverage for flat and directory hubs, relative/absolute/escaped/malformed links, split plans, single-owner pointer plans, and parity between shell and native commit paths. Keep drift/preflight responsible for stale or missing specs after planning.

## Benefits
- Stops malformed spec declarations before they reach a committed Ready issue.
- Produces an immediate, actionable validation error with canonical examples.
- Reuses existing spec path rules instead of introducing a second validator.
- Preserves valid plans and existing split/single-owner layouts.
- Adds parity and real-path regressions for both native and shell entrypoints.
