**Spec hub:** [docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)

## Context

Part 1 of 3 of the multi-harness foundation (#1144). It adds the adapter contract without moving any existing file.

**Implements:** Adapter Contract and Capability Model; Target Layout (`adapters/<harness>/`)

## What to do

- Define the version-1 shared schema for `adapters/<harness>/adapter.json`, with the stable capability vocabulary and the `native` / `emulated` / `unsupported` statuses.
- Add a validator: unknown schema versions and missing or malformed manifests fail explicitly, before skill discovery.
- Add `adapters/claude-code/adapter.json`, with every capability Claude Code needs today declared `native` or `emulated` with a proof.
- Add `adapters/pi/adapter.json`, marking capabilities not yet implemented as `unsupported`, with a reason and remediation. #1145 upgrades them.
- Add tests for the schema, the validator and both manifests.

## Acceptance criteria

- Both manifests pass the shared schema.
- Malformed, missing and unknown-version manifests fail with an explicit diagnostic.
- Existing behavior is unchanged: this part only adds files.

## Ownership

`harness` owns `adapters/<harness>/`. The `architect` keeps the cross-harness schema and capability contract.

## Dependencies

First part. Blocks the capability resolution part of #1144.

## Contract details

- **Location:** the version-1 schema, the capability vocabulary and the validator live in `core/lib/`, written as code with no new runtime dependency. "Shared schema" means one schema for every harness, not the `shared/` folder.
- **Top-level fields:** `schemaVersion` (`1`), `harness` (equal to the adapter folder name), `adapterVersion`, `harnessVersion` (`min`, `exactForConformance`), `discovery` (`skillRoot`, `canonicalSource`) and `capabilities`, as shaped in the spec hub. All are required.
- **Capabilities:** every manifest declares all 18 identifiers of the hub vocabulary, each with a `status` (`native`, `emulated` or `unsupported`), a non-empty `mechanism` and a non-empty `proof`.
- **Failures:** a missing or unreadable file, invalid JSON, an unknown `schemaVersion`, a schema violation, an unknown capability identifier or an unknown field fails with a diagnostic naming the manifest path and the offending field.
- **Harness name:** it is checked against `^[a-z0-9]+(-[a-z0-9]+)*$` before it is used to build a path.
- **Formats:** `adapterVersion`, `harnessVersion.min` and `harnessVersion.exactForConformance` are `X.Y.Z` strings. `discovery.skillRoot` and `canonicalSource` are non-empty relative paths, not checked for existence.

## Manifest values

| Field | `claude-code` | `pi` |
| --- | --- | --- |
| `adapterVersion` | `0.1.0` | `0.1.0` |
| `harnessVersion.min` and `exactForConformance` | `2.1.302` (the version CI installs) | `1.11.0` (spec hub) |
| `discovery.skillRoot` and `canonicalSource` | `../..` (today's layout) | `../..` until #1145 defines the Pi install |
| Capability status | `native` or `emulated` | all 18 `unsupported` |
| Proof id | `claude-code.<capability>` | `pi.<capability>` (planned) |

For `claude-code`, `native` means Claude Code provides the primitive directly. `emulated` means an Arcanum script or mod preserves the behavior (for example `context.handoff`, through `arcanum-next-step`). For `pi`, each `mechanism` states the reason and the remediation.

## Testing

Specs under `core/spec/` cover the schema, the validator (each failure case above) and the two checked-in manifests, including that `claude-code` has no `unsupported` capability. They run in the existing `core` test job, with no CI change.

## Out of scope

- `requires` and `alternatives` in skill frontmatter, per-step blocking and capability diagnostics (part 2 of #1144).
- Moving skills, installer and updater changes (part 3 of #1144).
- The Pi adapter code and its conformance proofs (#1145).
- A new `arcanum` command or skill script that calls the validator.
- Detecting or enforcing the installed harness version.

## Autonomous decisions

- **Schema and validator location:** `core/lib/`, not `shared/` or a new root folder (assumption: only native core needs it today; it can move to `shared/` if `cli/` ever needs it).
- **Validator wiring:** a library module only, with no command or shim; "fail before skill discovery" is its contract, and later parts call it (assumption: this part only adds behavior-neutral files).
- **Strictness:** all vocabulary capabilities are required, and unknown capability identifiers and fields are rejected in version 1 (assumption: strictness is easy to relax later and catches typos).
- **Proof for unsupported entries:** required too, as the planned proof id (the spec hub says every capability entry includes `status`, `mechanism` and `proof`).
- **Claude Code proofs:** stable identifiers naming the shipped behavior as the baseline; no behavioral conformance suite is built here (assumption: the existing regression suites stay the guard in this part).
- **Pi statuses:** every capability is `unsupported`, including those the hub expects to be `native` (the hub counts a row only once its proof passes).
- **`adapterVersion`:** `0.1.0`, independent of the Arcanum release version (assumption: avoids changing the release script).
- **Claude Code version:** `2.1.302` for both version fields, not enforced by anything in this part (the version `.circleci/config.yml` installs).
- **Discovery paths:** `../..`, describing today's layout; part 3 of #1144 updates them when skills move (assumption: the manifest should not point at a folder that does not exist).
- **New root folder:** `adapters/` is owned by `harness`, and `docs/agents/folder-structure.md` records it (the spec hub and the agent roster already say so).
- **Agent split:** `node` writes the validator and specs, `harness` writes the two manifests, and `architect` updates the docs (existing agent scopes).
- **Backward compatibility:** no existing behavior changes; `adapters/` has no `SKILL.md`, so Claude Code ignores it, and the manifests ship in the release zip as ordinary tracked files.
- **Security and performance:** the validator only reads a fixed manifest path and parses JSON, and nothing runs it in current flows.
- **Migration:** not applicable (no repository config changes shape).
- **Script-driven interaction:** not applicable (nothing prompts the user).
- **Harness name pattern:** lowercase words joined by single hyphens, `^[a-z0-9]+(-[a-z0-9]+)*$` (assumption: it admits `claude-code` and `pi` and rules out path traversal).
- **Version format:** `adapterVersion`, `harnessVersion.min` and `harnessVersion.exactForConformance` are three-part `X.Y.Z` strings, with no comparison between fields (assumption: every planned value has that shape, and nothing compares versions in this part).
- **Discovery path validation:** `skillRoot` and `canonicalSource` are non-empty relative path strings, and the validator does not check that they exist (assumption: an install target need not exist in the checkout).

## Follow-ups

- Add behavioral proofs for the `claude-code.<capability>` ids, so each Claude Code declaration is backed by a named test.
