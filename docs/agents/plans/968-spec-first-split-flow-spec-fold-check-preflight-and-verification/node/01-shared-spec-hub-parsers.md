# Shared spec-hub parsers
Add the pure parsing the preflight needs, sharing it with existing code instead of duplicating it. No I/O in this step.

- **Parts list.** `SpecResolver.#partTargets(content)` parses the `## Parts` link targets (fence-aware). Make it reusable: move it to a public static (e.g. `SpecHubMetadata.partTargets(text)`) and have `SpecResolver` call it, keeping its behaviour (its existing specs must stay green). The preflight resolves each target relative to the hub's directory, with the same confinement rule `SpecResolver.#confine` uses (expose that too if needed, rather than re-implementing it).
- **Fold-map units** — new pure util `core/lib/utils/spec-hub/SpecFoldMap.js`:
  - `hubSections(text)`: the hub's `##` headings, fence-aware, excluding `## Parts` and `## Fold map`.
  - `partSections(text)`: a part's `##` headings, fence-aware.
  - `parseLabel(unit)`: the three row-label forms from `docs/agents/specs.md` → `{ kind: 'part', part }`, `{ kind: 'part-sections', part, sections: [] }` or `{ kind: 'hub', sections: [] }`; anything else is `{ kind: 'invalid' }` (reported as unmapped/invalid by the preflight).
  - `gaps({ hubText, parts: [{ name, text }], foldMap })`: the unmapped entries, in hub order: each listed part with no `part` or `part-sections` row; each hub section with no `hub:` row naming it; for a part mapped by section, each of its `##` sections missing from every `part-sections` row for that part. Rows come from `SpecHubMetadata.parse(text).foldMap` (`drop` rows still count as mapped).
  - `destinationPaths(destination)`: the backticked paths of a non-`drop` cell, with any parenthesised note and `#fragment` stripped.
  - `destinationProblem(path)`: `null`, or why it is refused: does not start with `docs/agents/`, is absolute, has a `..` segment, or is inside `docs/agents/specs/`.

## Files to Change
- `core/lib/utils/spec-hub/SpecHubMetadata.js` — public `partTargets` (moved from `SpecResolver`).
- `core/lib/utils/spec-hub/SpecResolver.js` — use the shared parser.
- `core/lib/utils/spec-hub/SpecFoldMap.js` — new.
