# Define capabilities and skill declarations

Relies on: [Scope and Epic Boundaries](../../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#scope-and-epic-boundaries) and [Key Decisions](../../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#key-decisions).

## Files to Change
- `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` — define the stable vocabulary and frontmatter declaration semantics.

Document stable capability names for skill discovery/invocation/metadata, subagents, context handoff/clear, structured choice/TTY, permissions, unattended work, configuration, shell/file/git/GitHub operations. Specify that names are versioned contract values rather than harness API names.

Specify canonical frontmatter `requires` as a flat capability list and `alternatives` as a separate ordered mapping. Canonical skill text must not branch on harness names or inspect adapter internals.
