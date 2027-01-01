## Context

Arcanum manages two labels that mean roughly the same thing:

- `Needs Input`: set by `/auto-fix-all` when it is blocked on an answer.
- `Question`: part of the default label set, and only logged by `monitor-issues`.

We only need `Question`.

## Scope

### Skills and code

Replace the `needs_input` tag with `question` in:

- the bash and Node tag maps (`arcanum/_lib/tags.sh`, `core/lib/utils/issue/Tags.js`);
- `auto-fix-all`, `auto-rewrite-issue` and `monitor-issues` (both the shell and native versions);
- the default label lists (`init-claude/scripts/lib/label_config.sh`, `core/lib/services/LabelConfig.js`);
- the related specs and docs.

`OUTCOME=needs-input` is an internal result value, not a label, and can stay.

### Migration

In this order:

1. Make sure `Question` exists with color `#5319e7`, renaming GitHub's default `question` label if that is what the repo has.
2. Add `Question` to every issue and PR labeled `Needs Input` (matched case-insensitively), **open and closed**, with no result cap cutting the list short.
3. Delete `Needs Input` only if every relabel succeeded, so a partial failure can be rerun.
4. In the local label config (`.claude/state/init-claude-config.json`), remove `Needs Input` and add `Question` if it is missing.

The local config is git-ignored, so other checkouts of the same repo could recreate `Needs Input` on their next label sync. This has to be handled.

The existing 2.8.0 migrations create `Needs Input`, so a repo running all pending migrations must still end up with only `Question`.

## Behavior changes

`Question` now means "arcanum is blocked on an answer", including when a person applied it just to ask something:

- enqueuing an issue removes `Question`, as it removes `Needs Input` today;
- `monitor-issues` must treat `Question` as blocking a rewrite, so a body with unanswered questions is not overwritten.


## Out of scope

- Released migrations (including 2.8.0) and their spec stay unchanged.
- Internal names that are not the label (`OUTCOME=needs-input`, `flag_needs_input.md`, the "needs input" wording in run summaries) are not renamed.
- Historical records under `docs/agents/issues/` and `docs/agents/plans/`.

## Implementation notes

- The migration ships as new entries under `arcanum/migrations/repos/next/`: a `repo`-scoped one for the GitHub labels and relabeling, and a `local`-scoped one for the label config, so every checkout runs the latter. Both must be idempotent.
- The relabeling entry is not skippable and exits non-zero on a partial failure, so it is retried.
- Label sync (`init-claude`, shell and native) ignores a `Needs Input` entry left in a local config, so a checkout that has not migrated yet cannot recreate the label.
- Docs to update include `README.md`, `docs/guides/arcanum-repo-config.md`, `docs/agents/architecture/issue-tags.md` (merge the two tag rows), `docs/agents/architecture/issue-phase.md`, `docs/agents/tag-mutations.md` and the `auto-enhance-issue` / `auto-discuss-issue` step files.
- `question` stays a log-only actionable tag in `monitor-issues`; its log message is reworded so it no longer says the agent has to answer.

## Testing

- Update the tag map, label config, label sync, queue and `monitor-issues` specs, including shell and native parity.
- Add specs for the new migrations: a repo with GitHub's default `question` label, with neither label, with open and closed issues and PRs to relabel, a partial relabel failure (label kept, non-zero exit), a rerun, and a run of all pending migrations starting before 2.8.0.

## Autonomous decisions

- **Scope boundaries:** rename the label and its tag only; released migrations, internal result names and historical docs stay as they are (assumption: smallest scope that meets the goal).
- **Alternative solutions:** replace `needs_input` with `question` outright, with no alias for the old tag (the body asks for a replacement).
- **Edge cases, stale checkouts:** a `local`-scoped migration cleans each checkout's config, and label sync ignores a leftover `Needs Input` entry (assumption: covers checkouts that sync before migrating, and is easy to revert).
- **Edge cases, partial relabel failure:** keep `Needs Input`, fail the migration and retry it (the body requires a rerun to be possible; non-skippable follows the migration runner convention).
- **Edge cases, monitor log message:** keep `question` log-only and reword its message (assumption: smallest change that matches the new meaning).
- **Backward compatibility:** a `Question` applied by a person now counts as blocked, as the body states; repos are expected to run the migration after updating, and until then issues still labeled `Needs Input` are not treated as blocked (assumption: no temporary alias, smallest scope).
- **Testing strategy:** unit and parity specs plus migration specs, following the existing ones under `core/spec/`.
- **Performance and security:** list issues and PRs with full pagination; no new permissions or attack surface (the body requires no result cap).
- **Migration needed:** yes, under `arcanum/migrations/repos/next/`, shipped in the same version as the change (repository convention).
- **Script-driven interaction:** not applicable (no new prompt; the migration runs through the existing `arcanum-migrate` flow).
- **New root-level folder:** not applicable (no new folder).
- **Existing `Question` label with another name casing or color:** the `repo` migration edits it to `Question` with `#5319e7`, which keeps it on the issues that carry it (the body requires that name and color).
- **Local config already holding a `question` entry:** match it case-insensitively and leave it as it is, without adding a second one (assumption: follows the `2.8.0/002` upsert convention).
- **Local migration skippability:** skippable, like `2.8.0/002` (assumption: label sync already ignores a leftover `Needs Input` entry, so skipping it is harmless).
- **Spawned sub-issues:** no new rule; `Question` is a canonical tag, so the existing label carryover already keeps it off sub-issues (existing convention).
