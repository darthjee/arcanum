# Fix repo-relative spec paths in generated implementation plans

## Context

Generated implementation plans can write the spec link in a plan-file-relative form instead of a repo-relative form. For example, a plan under `docs/agents/plans/<id>/...` generated:

`Spec: [Port Arcanum to Multiple Agent Harnesses](../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md)`

The spec preflight correctly rejects this as a non-canonical hub path. Plan generation therefore needs deterministic handling of the spec link, so that every plan, including split plans and single-owner pointer plans, records the canonical repo-relative hub path.

## What needs to be done

- Update the plan-generation instructions and implementation as needed, so that the `Spec:` line is produced deterministically.
- Cover single-plan, split-plan and single-owner plan generation.
- Add regression coverage for split and single-owner plan output.
- Verify spec drift and spec preflight on a real split plan fixture.

## Acceptance criteria

- [ ] Every generated `Spec:` link in `plan.md` or agent owner plan files uses a repo-relative hub path.
- [ ] The link never uses `../`, `../../`, or any path resolved relative to the plan file's directory.
- [ ] Canonical examples use paths such as `docs/agents/specs/<topic>/specs.md` or `docs/agents/specs/<topic>.md`.
- [ ] Single-plan, split-plan and single-owner plan generation all produce the same canonical form.
- [ ] Spec drift and spec preflight accept the generated plan without path normalization or manual repair.
