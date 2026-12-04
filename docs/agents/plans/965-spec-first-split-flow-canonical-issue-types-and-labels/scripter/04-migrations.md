# next/ migrations for existing repos
Run `arcanum/migrations/generate_next.sh --type script` twice. It assigns the next free ids in `arcanum/migrations/repos/next/` (currently `001` is taken, so expect `002` and `003`) and creates the skeleton files and `migrations.json` entries. Then fill them in, modelled on `arcanum/migrations/repos/1.2.0/001.sh` and `002.sh` (`Epic`):

**First migration (`applies_to: "repo"`): create the GitHub labels**
- Source `../../../_lib/origin.sh` and `../../../_lib/spec_type_labels.sh`.
- `config`: prints `{"skippable": true}`.
- `run`:
  - resolve `repo_ref` with `get_repo_ref "."`;
  - fetch the existing names once with `gh label list -R "$repo_ref" --limit 1000 --json name -q '.[].name'`;
  - for each pair in `SPEC_TYPE_LABEL_PAIRS`: if the name is already present (`grep -qixF`), echo that it is present; otherwise `gh label create "<name>" -R "$repo_ref" --color "<colour>"` and echo that it was created;
  - never call `gh label edit`.
- Set `"applies_to": "repo"` and `"skippable": true` in `migrations.json` (fix the generated entry if needed).

**Second migration (`applies_to: "local"`): upsert into `init-claude-config.json`**
- Following `1.2.0/002.sh`: when `.claude/state/init-claude-config.json` exists, for each pair whose name is not already there (ignoring case), run `init-claude/scripts/write_label_config.sh add "$INIT_CLAUDE_CONFIG" "<name>:<colour>"`.
- When the file is missing, do nothing and exit 0.
- `"applies_to": "local"`, `"skippable": true`.

**Description files**
- Write each one's `.md` summary: what it does, that it is safe to skip or re-run, that it never recolours or renames, and that the split creates any missing label on demand anyway.
- Follow the "Referencing pending migrations" conventions in `docs/agents/architecture/per-repo-migrations.md`.

## Files to Change
- `arcanum/migrations/repos/next/00N.sh` and `00N.md`: the repo label-creation migration (id from `generate_next.sh`).
- `arcanum/migrations/repos/next/00M.sh` and `00M.md`: the local config upsert migration.
- `arcanum/migrations/repos/next/migrations.json`: the two new entries (created by `generate_next.sh`, corrected for `applies_to`).
