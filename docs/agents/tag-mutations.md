# GitHub Issue Tag Mutations

<!-- AUTO-GENERATED, DO NOT EDIT BY HAND. Run scripts/generate_tags_table.sh to refresh. -->

One row per call site, across all skills, that mutates a GitHub issue tag/label — both the semantic `mark-*` wrappers and the generic `add-tag`/`remove-tag` calls. Both mechanisms bottom out in the shared `arcanum/_lib/tag_mutate.sh` helpers (not repeated per row below). `shipit` is out of scope — it is never applied without an explicit human choice, and no tag-mutation script ever adds or removes it (`/arcanum-create-issue` sets it only at creation, after an explicit confirmation). See [architecture/issue-tags.md](architecture/issue-tags.md) for the narrative version.

| Skill | Step | Entrypoint | Tags Added | Tags Removed |
| --- | --- | --- | --- | --- |
| arcanum-migrate | (SKILL.md) | `arcanum/migrations/ledger.sh` | - | - |
| arcanum-migrate | (SKILL.md) | `arcanum-migrate/ledger.sh` | - | - |
| arcanum-split-issue | 1 (fetch.md) | `arcanum-split-issue/scripts/github.sh` | planning | idea,writting,created |
| auto-discuss-issue | (run.md) | `discuss-issue/scripts/github.sh` | refined | created,idea,writting |
| auto-enhance-issue | (run.md) | `enhance-issue/scripts/github.sh` | enhancing | idea,writting |
| auto-enhance-issue | (run.md) | `enhance-issue/scripts/github.sh` | created | idea,writting,enhancing |
| auto-fix-all | 3 (flag_needs_input.md) | `auto-fix-all/scripts/github.sh` | needs_input | - |
| auto-resolve-issue | 4 (process_one_issue.md) | `auto-fix-all/scripts/github.sh` | fetched | - |
| auto-resolve-issue | 4 (process_one_issue.md) | `auto-fix-all/scripts/github.sh` | - | fetched |
| auto-resolve-issue | 4 (process_one_issue.md) | `auto-fix-all/scripts/github.sh` | working | - |
| auto-rewrite-issue | (run.md) | `monitor-issues/scripts/github.sh` | - | created |
| discuss-issue | 2 (discuss_and_save.md) | `discuss-issue/scripts/github.sh` | refined | created,idea,writting |
| discuss-issue | 2 (discuss_and_save.md) | `discuss-issue/scripts/github.sh` | ready | refined |
| enhance-issue | 1 (fetch.md) | `enhance-issue/scripts/github.sh` | enhancing | idea,writting |
| enhance-issue | 4 (publish.md) | `enhance-issue/scripts/github.sh` | created | idea,writting,enhancing |
| plan-issue | 3 (write_and_confirm.md) | `discuss-issue/scripts/github.sh` | ready | refined |
