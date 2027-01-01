**Spec hub:** [docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)

## Context

Part 2 of 3 of the multi-harness foundation (#1144). It uses the adapter contract to check capabilities.

**Implements:** Adapter Contract and Capability Model (skill declarations; reporting, fallback and step-level failures)

## What to do

- Declare `requires` and `alternatives` in the frontmatter of the canonical `SKILL.md` files.
- Add a deterministic script that reads the adapter manifest and checks a step's required capabilities, trying alternatives in declared order. Skill prose never branches on harness names.
- Block only the affected step, with an explicit diagnostic, when a capability is missing, `unsupported` or an unproven emulation.
- Add tests for capability resolution, alternatives, headless behavior and diagnostics.

## Acceptance criteria

- Unsupported, missing or unproven capabilities block only the affected step.
- No current Claude Code flow becomes blocked.
- Headless fallback uses only a declared mechanism, never free-text yes/no.

## Dependencies

Blocked by the adapter contract part of #1144. Blocks the relocation and migration part.

## Capability check

- **Command:** a native-only `capability-check` command in `core/lib/`, with the shim `arcanum/_lib/capability_check.sh`, called with the repo path, the skill name and one or more names. A name is either an entry of the skill's `requires` or a key of its `alternatives`.
- **Sources:** the manifest and the `SKILL.md` frontmatter are read from the arcanum install root, not from the target repository. The manifest is loaded through the validator added in #1155.
- **Harness:** taken from the `ARCANUM_HARNESS` environment variable, `claude-code` when unset. Skill prose never passes or branches on it. `engine_dispatch` drops unlisted variables, so the shim must forward it.
- **Output:** `KEY=value` lines giving each name's status or the selected alternative. Exit `0` when every name is available, `3` when a step is blocked, `1` on an error.
- **Several names:** every name given is evaluated and reported, not only up to the first blocked one.
- **Diagnostics:** a blocked result names the skill, the capability, the harness, the reason (`undeclared`, `missing`, `unsupported` or `unproven`) and the manifest `mechanism` with its remediation.
- **Proof:** a `native` capability is available. An `emulated` one is available only when its `proof` id is listed in `adapters/<harness>/proofs.json`. The Claude Code file lists its current emulated proofs and the Pi file lists none.
- **Proof records:** `proofs.json` is a JSON list of proof id strings. A missing file means nothing is proven. A malformed file is an error.

## Skill declarations

- Every canonical `SKILL.md` declares `requires`, plus `alternatives` where the skill has more than one way to do the same thing.
- Steps that depend on a host primitive (subagents, handoff and clearing, user choices and prompts, permissions, unattended loops) call the check before acting, and a blocked result stops only that step.
- A call names the skill that owns the step file it is written in, and that skill's frontmatter declares the names, even when another skill follows that file.
- In an unattended run, a blocked step counts as that step's failure and takes the skill's existing failure path, without prompting.
- Alternatives are listed in the order the current flow tries them (for a user choice, `tty.prompt` before `user.structured_choice`), so behavior does not change.

## Edge cases

- A missing or malformed manifest, an unknown schema version or an unknown harness fails the check with the validator's diagnostic, and the step does not run.
- A malformed declaration, a capability outside the vocabulary or an `alternatives` key that equals a capability id is an error.
- A name whose alternatives are all unavailable blocks the step and reports why each one failed.
- The check reads the manifest only and does not detect headless runs. The selected mechanism keeps its current headless behavior (`tty.prompt` exits `4`, and an unavailable `AskUserQuestion` means the command is printed to run manually), never a free-text yes/no.

## Scope boundaries

- In: the frontmatter declarations, the check command and shim, the proof records, the step calls and their tests.
- Out: Pi capability implementation and proofs (#1145), moving skills under `skills/` (#1157), harness version detection, and behavioral conformance tests for Claude Code.

## Testing strategy

- `core` specs cover native, emulated, unproven, unsupported, missing and undeclared capabilities, alternative order, manifest failures and diagnostics.
- A routing spec runs the shim end to end in every `engine.mode`, including that `ARCANUM_HARNESS` is forwarded.
- A spec validates every checked-in `SKILL.md` declaration and asserts that none of them is blocked on `claude-code`.

## Autonomous decisions

- **Active harness:** `ARCANUM_HARNESS`, defaulting to `claude-code` (assumption: it is the only harness that can run skills today, so no adapter change is needed now).
- **Per-step requirements:** the step passes the names it needs and the script checks them against the flat frontmatter declaration (the spec hub defines a flat `requires` list, not a per-step map).
- **Proof of emulation:** a `proofs.json` list per adapter, leaving the version-1 manifest schema unchanged (assumption: this is the smallest way to tell a proven emulation from an unproven one).
- **Claude Code proofs:** its current emulated proof ids are recorded as proven, as the shipped baseline (#1155 takes these ids as the baseline, and no current flow may be blocked).
- **Which steps are wired:** only steps that depend on a host primitive; shell, file, git, GitHub, discovery and metadata capabilities are declared but not checked step by step (assumption: smallest scope that meets the acceptance criteria).
- **Alternative order:** mirrors the current flow (backward compatibility).
- **A check that cannot run:** blocks the step with the script's error, including when Node is unavailable (assumption: failing closed, consistent with the other native-only commands).
- **Permission grants:** no new grant in `init-claude` (assumption: the shim is called like the other shared `arcanum/_lib` shims).
- **Alternative solutions:** checks written in skill prose, or branching on harness names, are rejected (stated in this issue and the spec hub).
- **Backward compatibility:** no current Claude Code flow is blocked or changes which mechanism it uses.
- **Security and performance:** the skill and harness names are validated before building paths, no permission is broadened, and the cost is one local script call per checked step.
- **Migration:** not applicable (no repository config changes shape).
- **Script-driven interaction:** not applicable (the check never prompts).
- **New root folder:** not applicable (no new top-level folder).
- **Delivery:** one PR. `node` writes the command and specs, `scripter` the shim, `harness` the proof files, `skill-writer` the frontmatter and step calls, and `architect` the docs (existing agent scopes).
- **Skill named in a call:** the skill that owns the step file, even when another skill follows it (assumption: one declaration per file keeps it checkable and needs no extra argument).
- **Several names in one call:** all are evaluated and reported, and any blocked name gives exit `3` (assumption: gives the full diagnostic in one call).
- **Proof record format:** a JSON list of proof ids; a missing file proves nothing and a malformed one is an error (assumption: simplest shape, failing closed).
- **Blocked step in unattended runs:** uses the skill's existing failure path, with no prompt (existing convention of the `auto-*` skills).

## Follow-ups

- Replace the baseline entries in `adapters/claude-code/proofs.json` with proofs backed by named behavioral tests.
- Check the fail-closed rule for a missing Node against the "no current Claude Code flow becomes blocked" criterion: `engine.mode=shell` is the default, so a wired step in a skill that runs today without Node would become blocked there. The plan should list any such step.
