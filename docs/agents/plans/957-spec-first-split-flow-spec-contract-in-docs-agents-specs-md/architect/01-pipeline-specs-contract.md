# Write the `## Pipeline specs` contract

Insert one new top-level section into `docs/agents/specs.md`, immediately before `## Active specs` (after the general `## Lifecycle`). Nothing above it is rewritten, and the index table stays last. Shape:

```markdown
## Pipeline specs

A pipeline spec is created by the issue pipeline and is identified by an `Origin` hub field. It follows the lifecycle below instead of the general one. Standalone specs ignore this section.

### Hub fields
### Fold map
### Lifecycle
### Status
```

Content of each subsection (source: the issue's Scope, Pipeline and standalone specs, Edge cases and Performance and security sections, plus `flows.md` and `fold.md`):

- **Hub fields**
  - Pipeline hubs carry a bullet list directly under the H1 title, with this exact line syntax: `- **Status:** <value>`, `- **Origin:** #N`, `- **Folded by:** #N`.
  - Classification: a hub is a pipeline spec when it declares `- **Origin:** #N`; any other hub is standalone. Standalone hubs keep whatever status form they use and are not rewritten.
  - `Origin` and `Folded by` are required on pipeline hubs and absent on standalone hubs. `Folded by` is required from generation onward (the first split creates the fold issue, so its number is known when the hub is written).
  - `Origin` and `Folded by` take a bare `#N` in the same repository. URLs and cross-repo references (`owner/repo#N`) are invalid.
  - The field lines are not a section.
- **Fold map**
  - Every pipeline hub carries a `## Fold map`: a two-column table with header `Part / section | Destination`.
  - Row labels, three forms: `` `part.md` `` (whole part), `` `part.md`: Section, Section `` (part mapped by section; then every `##` section of that part appears in some row), `hub: Section, Section` (hub sections). A single-file hub has no `## Parts` and uses only `hub:` rows.
  - Coverage: every part listed under `## Parts` and every `##` section of the hub except `## Parts` and `## Fold map` has a row. The map itself is never folded.
  - Destination cells: either `drop`, optionally followed by a parenthesised reason, or one or more backticked paths joined by ` and `, each optionally followed by a parenthesised note. `drop` never appears alongside a path. Every path starts with `docs/agents/` and contains no `..`. A path that does not exist yet is allowed; the fold creates it.
  - The generation issue starts the map, enhancement issues refine it, the fold only carries it out.
- **Lifecycle**
  - The phase table from `flows.md#spec-lifecycle` (Split, Generation issue, Enhancement issues, Implementation issues, Fold issue — actor and effect on `docs/agents/specs/`), adapted to be repo-agnostic.
  - It ends in the fold: the fold issue (named by `Folded by`) writes the durable content into `docs/agents` per the Fold map, removes the spec files, and removes the spec's row from this index. Do not describe step order, `spec_fold_check` or the provenance footer.
- **Status**
  - Fixed vocabulary `Drafting` / `Ready` / `Implementing`, with the meaning and setter of each from `flows.md#pipeline-spec-status`. No final status, because the fold removes the spec.
  - Status can move backwards: opening a new enhancement issue moves `Ready` or `Implementing` back to `Drafting`.
  - The issue that moves the phase updates the hub `Status` and the Status column of the spec's index row in the same PR.
  - The index table has no kind column: its Status column holds one of these words for pipeline specs and free text for standalone specs.
  - The fold refuses only on `Drafting` (both `Ready` and `Implementing` may be folded) — state it only as a status rule, not as fold mechanics.

Keep the prose generic (no arcanum-specific skill names beyond what is needed, no link to `docs/agents/architecture/spec-pipeline.md`), since the file is shipped to consumer repositories through the template.

## Files to Change
- `docs/agents/specs.md` — insert the `## Pipeline specs` section before `## Active specs`.
