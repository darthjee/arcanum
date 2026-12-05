# Re-point doc links

In `docs/agents/architecture/config-keys.md`, the `arcanum-split-issue.spec_flow` row links `../specs/spec-first-split-flow/interaction.md#config-keys`. Replace that link with `[spec pipeline](spec-pipeline.md#the-splits-flow-question)`.

Then grep `docs/agents/` (excluding `issues/`, `plans/` and the spec directory itself) for any other `spec-first-split-flow/` link, and rewrite it with the plan's "Reference rewrite map". Provenance footers keep the hub path.

Also check `README.md`, `AGENTS.md` and `.github/`.

## Files to Change
- `docs/agents/architecture/config-keys.md`: the `spec_flow` row link.
- Any other `docs/agents/` or root doc the grep finds.
