**Spec hub:** [docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)

## Context

This issue refines the multi-harness spec for #1092. Read the hub first; it is the source of truth. The generation issue is #1093.

## Problem

The hub names Pi `1.11.0` and the capability vocabulary, but has no per-capability pass criterion or proof, so Pi.dev parity cannot be verified or claimed. The conformance matrix is still listed under its `## Open Points`.

## What to do

- Resolve the hub's open points on the supported Pi.dev version and capability-by-capability conformance criteria.
- Select and justify a minimum supported Pi version/API for implementation and smoke testing.
- Map the Claude Code baseline to Pi.dev for skill discovery/invocation, subagents, context handoff/clearing, unattended loops, permissions, configuration, install/update, and validation/documentation.
- Define the conformance matrix, Claude regression checks, Pi.dev integration/smoke tests, and least-privilege/security checks needed to claim parity.
- Update the hub's relevant sections and keep its `## Fold map` complete.

## Acceptance criteria

- The hub names a supported Pi version/API and defines measurable parity criteria for each required capability.
- The hub defines an adequate regression, integration, installation, and security test strategy.
- The Pi version/conformance open points are resolved and the Fold map remains valid.
- As the final enhancement, set the hub `Status` to `Ready` only after the other formal enhancement issues are closed.

## Dependencies

Blocked by #1093 and by the other formal enhancement issues.

## Scope

In scope: updates to the spec hub only (supported version, conformance matrix, parity criteria, test strategy, Open Points, `## Fold map`, `Status`).

Out of scope: adapter, installer, test or CI code; creating the implementation Epics; other harnesses; fixing #1105.

## Supported Pi version

- Package `@earendil-works/pi-coding-agent`, version `1.11.0`, on Node `>=22.19.0`. It is both `harnessVersion.min` and `harnessVersion.exactForConformance`, as the hub already states.
- Justification to record in the hub: it is the installation the adapter is developed against, and it documents the primitives the adapter relies on (Agent Skills discovery, `/skill:<name>`, `registerTool`, `registerCommand`, `tool_call` blocking, `ctx.ui` prompts, `ctx.newSession`, print/JSON/RPC modes).
- A version below the minimum is refused with an actionable message. A newer version (for example `1.12.0`) installs with a warning that it is not conformance-verified, and no parity claim is made for it until the suite passes and the manifest is updated.

## Conformance matrix

Starting mapping for Pi `1.11.0`. `Status` is the expected classification; a row only counts once its proof passes. Proof ids are `pi.<capability>`.

| Capability | Claude Code baseline | Pi mechanism | Status | Pass criterion |
| --- | --- | --- | --- | --- |
| `skill.discovery` | skills under `~/.claude/skills` | Pi skill directories | native | every canonical skill is listed once, with no load warning or name collision |
| `skill.invocation` | `/name args` | `/skill:name args` | native | each skill loads by name and receives the arguments unchanged; skill-to-skill chaining resolves |
| `skill.metadata` | `name`, `description` | same frontmatter | native | names and descriptions match the canonical source |
| `subagent.dispatch` | specialist agents from `.claude/agents/` | adapter extension tool running a separate `pi` process | emulated | the named agent runs with its own context and scoped tools, and returns its result; an unknown agent fails explicitly |
| `subagent.parallel` | concurrent dispatch | same tool, parallel mode | emulated | two independent agents overlap in time and both results, including a failure, are returned |
| `context.handoff` | `arcanum-next-step` handoff tool | extension tool and command using `ctx.newSession` | emulated | the command runs in the new session exactly once; non-Arcanum commands are rejected; a second pending handoff is refused |
| `context.clear` | `/clear` | `ctx.newSession` | emulated | the continuation sees none of the earlier conversation |
| `user.structured_choice` | `AskUserQuestion` | extension tool using `ctx.ui.select` / `ctx.ui.confirm` | emulated | only offered options are returned; dismissal means no; with no UI it reports unavailable |
| `tty.prompt` | scripts prompting on `/dev/tty`, exit `4` fallback | same scripts run from the Pi shell tool | emulated | a script either prompts without corrupting the Pi UI or exits `4` with `FALLBACK=chat` |
| `permission.prompt` | host approval prompt | extension gating `tool_call` with `ctx.ui.confirm` | emulated | a gated call runs only after approval; with no UI it is blocked |
| `permission.allowlist` | allow rules and `allowed-tools` | same gate with an explicit allowlist (Pi ignores `allowed-tools`) | emulated | only listed operations skip the prompt; anything unmatched is prompted or blocked |
| `unattended.loop` | `/loop` | adapter extension driving repeated turns or `pi --print` runs | emulated | repeats until the stop condition, honors a stop request, and never runs two iterations at once |
| `unattended.reentry` | resuming after clear or interruption | state persisted by scripts, re-entered in a new session | emulated | an interrupted run resumes without repeating a completed push, PR or merge |
| `config.resolve` | arcanum config tiers and `.claude/configuration/*.json` | the same files read by the same scripts | native | every tier resolves to the same value under both harnesses |
| `shell.execute` | Bash tool | `bash` tool | native | scripts run with explicit repo paths and keep their stdout and exit codes |
| `file.read_write` | Read, Edit, Write | `read`, `edit`, `write` | native | repository files are read and changed as expected |
| `git.operations` | scripts | same scripts | native | scoped branch, commit and push behavior matches |
| `github.operations` | scripts using `gh` | same scripts | native | issue and PR operations authenticate through the existing `gh` login inside a Pi session |

Each row is implemented as the adapter manifest's capability entry and also records harness version, interactive behavior, headless behavior and blockers.

## Parity criteria

Pi.dev parity is claimed only when all of these hold on `1.11.0`:

- Every capability required by any shipped skill is `native` or `emulated`, has a passing proof in interactive and headless mode (headless may pass by blocking or falling back explicitly, as the row states), and has no open blocker.
- Every shipped skill loads, and each of these flows passes end to end: an interactive issue flow, a specialist dispatch, a handoff with clear, and an unattended pipeline over at least two items.
- Fresh install, migration of each recognized existing install, repeat install, update and conflict cases pass.
- Pi installation, invocation differences, permission behavior, supported version and limitations are documented.
- The Claude Code regression suite passes unchanged.

## Test strategy

- **Claude Code regression:** the existing `core`, `cli`, `shared` and script suites stay green, plus checks that layout migration keeps discovery, invocation, handoff, loops, permissions and configuration resolution working.
- **Pi conformance:** deterministic tests under `adapters/pi/`, run in CI against the pinned `1.11.0`, needing no model credentials. They cover manifest schema validation and one proof per matrix row, using a scripted or stubbed model where a turn is needed.
- **Pi smoke test:** a real-model run of the end-to-end flows above on `1.11.0`, run before a release that claims or changes Pi support, with version, date and result recorded.
- **Installation:** fresh, existing Claude Code, git-clone and existing Pi skill installs, run twice each for idempotency, plus user-owned conflicts left untouched.
- **Security and least privilege:** unmatched tool calls are blocked in headless mode; the allowlist is not broader than the Claude Code one; subagents get no more tools than their definition; project-local agents and skills need project trust; handoff rejects non-Arcanum commands; no credential is written to files or logs. Document that the permission gate is not a sandbox.

## Autonomous decisions

- **Scope boundaries:** spec hub documentation only (the issue asks to update the hub; the hub leaves implementation to later Epics).
- **Alternative solutions (supported version):** keep `1.11.0` as minimum and conformance pin rather than move to `1.12.0` or declare a range (the spec already states it).
- **Alternative solutions (matrix location):** keep the matrix in the hub, with no part files (assumption: smallest scope).
- **Alternative solutions (invocation):** `/skill:name args` satisfies invocation parity, with no `/name` aliases (assumption: it is native and invokes by name with arguments).
- **Alternative solutions (subagents):** the adapter reads the target repo's existing `.claude/agents/` definitions, with no copies for Pi (assumption: avoids duplicated definitions that drift).
- **Edge cases:** headless or no-UI runs, unsupported Pi versions, interrupted unattended runs, pending or non-Arcanum handoffs, partial parallel failures and install conflicts are matrix or test cases (the spec requires covering them).
- **Version policy:** refuse older versions, warn on newer unverified ones (assumption: backward compatible and easy to tighten).
- **Backward compatibility:** Claude Code behavior is unchanged; this issue changes documentation only (the hub requires preservation).
- **Testing strategy:** credential-free conformance tests in CI plus a release-gated real-model smoke test (assumption: CI needs no provider secrets).
- **Performance and security:** permissions default to deny when no approval is possible, because Pi does not ask before tool calls by itself (the spec requires least privilege).
- **Migration needed:** no per-repository migration; Pi reads the same configuration files, and layout migration stays installation-level as the hub defines.
- **Script-driven interaction:** not applicable (this issue adds no prompt or script; the hub already defines the rule for install and update).
- **New root-level folder:** not applicable (`adapters/` and `skills/` ownership is already recorded in the hub).
- **GitHub authentication in Pi:** covered as the `github.operations` pass criterion; the fix stays in #1105 (assumption: smallest scope).
- **Open Points and Fold map:** replace the resolved conformance-matrix open point, add a Fold map row for every new hub section, and update the `hub: Open Points` row to match (the issue requires a complete Fold map).
- **Hub status:** keep `Ready`; the other formal enhancement issues, #1098 and #1099, are closed (the issue makes this the condition).
- **Claude Code baseline:** the behavior of the skills as shipped in this repository, with no Claude Code version pin (assumption: the hub asks to preserve current behavior and names no version).
- **Install, update and documentation parity:** measured by the parity criteria and installation tests, not as new matrix rows (the hub's stable capability vocabulary has no identifiers for them).

## Follow-ups

- #1105 (GitHub token not obtained inside Pi) must be resolved before `github.operations` can pass on Pi.
