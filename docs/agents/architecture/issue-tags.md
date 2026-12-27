# Issue Tags

Issue status is tracked via real GitHub labels on the issue — labels are the sole source of truth; there is no body-embedded tags block. Reading a tag means checking whether a specific label is present on the issue's `labels`; writing a tag means adding or removing that label via `gh issue edit --add-label`/`--remove-label`. `arcanum/_lib/tags.sh` defines the canonical-tag/label-name mapping (both directions) and exposes `extract_tags`/`has_tag`, which operate on a newline-separated list of label names (e.g. the output of `gh issue view ... --json labels -q '.labels[].name'`) rather than free body text — unrecognized labels are silently ignored.

| Canonical tag | GitHub label |
| --- | --- |
| `created` | `Created` |
| `ready_for_work` | `Ready for Work` |
| `shipit` | `shipit` |
| `working` | `Working` |
| `question` | `Question` |
| `fetched` | `Fetched` |
| `refined` | `Refined` |
| `ready` | `Ready` |
| `enqueued` | `Enqueued` |
| `idea` | `Idea` |
| `writting` | `Writting` |
| `enhancing` | `Enhancing` |
| `planning` | `Planning` |
| `split` | `Split` |
| `pr` | `PR` |
| `spawned` | `Spawned` |
| `epic` | `Epic` |
| `needs_input` | `Needs Input` |

**`shipit`** is never applied without an explicit human choice. No tag-mutation script ever adds or removes the `shipit` label (`arcanum/_lib/tag_mutate.sh` refuses any attempt at the shared-library level). The only place arcanum sets it is `/arcanum-create-issue`'s publish step, at issue creation, and only after the user explicitly confirms it at the dedicated `shipit` prompt (otherwise the issue is created without it). It marks an issue as pre-approved, so the per-issue pipeline (`auto-resolve-issue`, also run by `auto-fix-all` for each queued issue) skips PR review/monitoring and merges directly once CI passes (a stuck or timed-out CI wait stops with `OUTCOME=ci-stuck` and never merges; see [The CI wait contract](config-keys.md#the-ci-wait-contract)). Pre-approval is checked via `auto-fix-all/scripts/github.sh has-shipit-label` — the pipeline's only interaction with this tag is reading it. The pre-approval also extends to the merge action itself: `auto-resolve-issue/steps/process_one_issue.md`'s `shipit` branch calls `auto-fix-all/scripts/wait_ci_and_merge.sh` — a dedicated script, distinct from the `wait_ci.sh` + `scripts/github.sh pr-merge` pair the normal review-approved path still uses unmodified — so that Claude Code's own permission classifier can be allowlisted to run it without confirmation, scoped to exactly that one script rather than to `gh`/git write operations in general (see issue #170 and the incident on issue #167 it references, where the classifier blocked an otherwise-`shipit`-preapproved merge). The allowlist entry (`Bash(auto-fix-all/scripts/wait_ci_and_merge.sh *)`, written via `arcanum/_lib/permission_grant.sh`) is provisioned across all three config tiers by `arcanum/migrations/repos/0.16.0/001.sh` (local, `.claude/settings.local.json`), `002.sh` (repo, shared/committed `.claude/settings.json`), and `003.sh` (global, Claude Code's own cross-project `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json` — not arcanum's own `arcanum-config.json` in that same directory), plus `init-claude/setup_permissions.md` for freshly onboarded repos.

**`question`** marks an issue as having a question for the agent. `monitor-issues` detects it (via `arcanum/_lib/tag_actions.sh`'s `actionable_tags`) and logs that it needs an answer — actually answering it requires AI judgment, so that step is left to architect-level reasoning, not the polling script. Once answered, the label should be removed from the live GitHub issue via `monitor-issues/scripts/github.sh remove-tag <repo_path> <id> question`.

**`created`** marks an issue as ready to be read and rewritten by the agent. Unlike `question`, this action is now fully wired end-to-end: `monitor_issues.sh` pushes the issue id onto `monitor-issues/scripts/rewrite_queue.sh`'s queue (`.claude/state/monitor-issues-rewrite-queue.json`) as soon as the label is detected, unless the issue also carries a blocking label: `Enqueued`, `Needs Input` or `Ready for Work`. Such an issue is queued, flagged or about to be queued, and a rewrite would overwrite the body edits the pipeline makes on it. `monitor-issues` then logs `Skipping rewrite of #<id>: <label>` (naming the first match in that order) and counts the skip as a successful dispatch; only the `created` dispatch is skipped, so `question` and `ready_for_work` dispatch as before. The `auto-rewrite-issue` skill drains that queue: for each id it fetches the issue body and labels, skips the id (no body push, no tag removal, no re-push) when a blocking label is present, and otherwise rewrites it (architect-level AI judgment, the same kind of rewrite `discuss-issue/steps/discuss_and_save.md` performs but fully autonomous), pushes the new body to GitHub, then removes the label via `monitor-issues/scripts/github.sh remove-tag <repo_path> <id> created`. The label is also applied earlier in the pipeline, through an interactive human dialogue rather than a poll: `arcanum/_lib/github_issue.sh`'s `mark-created` subcommand, called by `enhance-issue`'s "Publish back to GitHub" step once a still-vague `Idea`/`Writting` issue has been fleshed out through the checklist-driven dialogue, adds `Created` and removes `Idea`/`Writting`/`Enhancing`, if present — deliberately never touching `refined`/`ready`, unlike `mark-refined`.

**`ready_for_work`** marks an issue as ready to be pushed to the `auto-fix-all` queue, backed by the `Ready for Work` label (distinct from the plain `Ready` label, which developers may still use informally to mean "well-defined" without triggering auto-enqueuing). Unlike the two tags above, this action is fully deterministic, so `monitor_issues.sh` performs it directly: it pushes the issue id via `auto-fix-all/scripts/queue.sh push <repo_path> <id>` as soon as the label is detected.

**`fetched`** and **`working`** are pipeline-status tags, not actionable ones — `monitor-issues` does not detect or act on them (they are not part of `arcanum/_lib/tag_actions.sh`'s `ACTIONABLE_TAGS`). They exist purely so the GitHub issue list reflects the per-issue pipeline's progress at a glance: it pushes `fetched` onto the live issue right after fetching/checking it (`auto-resolve-issue/steps/process_one_issue.md` step 2), then swaps it for `working` once the implementation plan has been written and coding is about to start (step 3). This applies only to the per-issue pipeline (`auto-resolve-issue`, and `auto-fix-all` through it) — the manual `/new-issue`, `/plan-issue`, and `/discuss-issue` skills never push either label.

**`refined`** marks an issue as discussed/confirmed but not yet planned. It's applied by `arcanum/_lib/github_issue.sh`'s `mark-refined` subcommand, called by `discuss-issue`'s "Push to GitHub" step right after its `update` call succeeds — it adds `Refined` and removes `Created`, if present.

**`ready`** and **`enqueued`** keep the live GitHub labels in sync with the pipeline stage an issue is actually in, so the label-based issue list doesn't drift stale while an issue is being discussed or queued. `ready` is applied by `arcanum/_lib/github_issue.sh`'s `mark-ready` subcommand, called by `discuss-issue`'s step 8 right after the `git push` that publishes the `issue-<id>` branch with the committed issue + plan — this is the point where the issue + plan are actually ready for `auto-fix-all`/`auto-fix-issue` to pick up; it adds `Ready` and removes `Refined`, if present (not `Created` anymore). `arcanum/_lib/github_issue.sh`'s shared `cmd_update` (also used by `auto-new-issue` to sync freshly authored issues) is untouched, so issues created that way are not marked `Ready`. `enqueued` is applied by `auto-fix-all/scripts/queue.sh`'s `_mark_enqueued` helper, called at the end of both the `save` and `push` cases — the only two places an id ever enters the queue — so it applies uniformly whether the id arrived via `auto-fix-all`'s initial seed, `monitor-issues` detecting `Ready for Work`, or `push-issue-to-queue`; for each id actually written it adds `Enqueued`, then removes `Ready for Work` and `Needs Input`, if present. `Created` is kept: it is a stage label, and removing it would send an enhanced issue back to enhance. `Enqueued` is never removed, so an issue that was queued once is never auto-rewritten again. These mutations are best-effort: a `gh` failure logs a warning to stderr and never blocks the underlying issue-sync or queue write.

**`idea`** and **`writting`** mark an issue as still being drafted by the user, before it reaches the `Created` stage — set manually by a human, not by any script. They're removed by `arcanum/_lib/github_issue.sh`'s `mark-created` subcommand, called by `enhance-issue`'s "Publish back to GitHub" step once the dialogue concludes — and, as a fallback for issues that skip `enhance-issue` and go straight to `discuss-issue`, also by `mark-refined` alongside `created`, the same call `discuss-issue`'s "Push to GitHub" step already makes — so they never linger on an issue past refinement either way.

**`enhancing`** marks an issue as actively being worked by `enhance-issue`'s AI-assisted dialogue, distinct from the passive `Idea`/`Writting` backlog state. It's applied by `arcanum/_lib/github_issue.sh`'s new `mark-enhancing` subcommand, called by `enhance-issue`'s fetch step as soon as an `Idea`/`Writting` issue is fetched for enhancement (removing `Idea`/`Writting`); it's removed again by the existing `mark-created` subcommand once `enhance-issue` publishes, alongside `Idea`/`Writting`. It is purely transient and scoped to `enhance-issue` only — `discuss-issue` does not use it.

**`pr`** is added by `auto-fix-issue`'s `pr-create`/`pr-ready` (`auto-fix-issue/scripts/github.sh`'s `_sync_pr_labels_and_state`, called from `cmd_pr_create`/`cmd_pr_ready`) once a PR exists for the issue, idempotently via `tag_mutate_add_label`, so the issue's label list reflects at a glance whether a PR is open. The same helper also refreshes `.claude/state/issue-<id>.json`'s `tags` field from the issue's current GitHub labels.

`auto-shipit` (PR-only — deliberately not part of the canonical issue-tag table above, since it is never read from or written to an issue) is a purely informational label with no reader anywhere in the pipeline. `_sync_pr_labels_and_state` adds it directly to the PR (`gh pr edit --add-label auto-shipit`) whenever the issue's refreshed tags include `shipit`, so a developer glancing at the PR's labels can tell at a glance that the underlying issue already had `shipit` approval — the `shipit` label on the issue itself is never touched.

**`planning`** and **`split`** track `arcanum-split-issue`'s own two-stage lifecycle on the *parent* issue being broken up — distinct from every tag above, none of which apply to a parent that stays open as a tracking issue after its work has moved to sub-issues. `planning` is applied by `arcanum/_lib/github_issue.sh`'s `mark-planning` subcommand, called by `arcanum-split-issue`'s fetch step as soon as the parent issue is fetched — it adds `Planning` and removes whichever of `Idea`/`Writting`/`Created` is present, since the skill can be invoked either before or after `enhance-issue`. `split` is applied by the same file's `mark-split` subcommand, called by `arcanum-split-issue`'s finishing script once every sub-issue has been pushed to GitHub and linked to the parent — it adds `Split` and `Epic` (see `epic` below) and removes `Planning`. The parent issue is never closed by this transition; it stays open, now labeled `Split`, as an umbrella issue that `auto-fix-all` does not pick up on its own. Each newly created sub-issue itself enters the pipeline fresh, labeled `Writting` (copied from the parent's labels with `Planning` swapped out), ready for `enhance-issue`/`discuss-issue`.

**`spawned`** marks an issue that was created by `arcanum/_lib/spawn_issue.sh` rather than through the normal `new-issue`/`enhance-issue`/`discuss-issue` flow — either a formal sub-issue produced by `arcanum-split-issue/scripts/create_sub_issue.sh` (always, via `--as-subissue`) or an ad-hoc issue spun off mid-dialogue by `enhance-issue`/`discuss-issue` when the discussion surfaces something that deserves its own issue. Unlike `split`, which marks the *parent* after a split, `spawned` marks the *child*/new issue itself. It's applied once, directly in the `gh issue edit --add-label` call `spawn_issue.sh` makes right after creating the issue (labels are the parent's own labels, filtered through an allow-list that strips every canonical pipeline tag — so `shipit` and friends never leak onto a freshly spawned issue — with `Spawned` always added on top), not through `mark-*`/`tag_mutate_add_label` like every tag above. It is permanent: no `mark-*` transition ever removes it, mirroring how `split` itself is never removed from the parent once applied.

**`epic`** marks an issue created to be split later rather than implemented directly (#687). It is a **non-actionable** pipeline tag: it is in the tag tables (`arcanum/_lib/tags.sh`, `core/lib/utils/issue/Tags.js`) but not in `ACTIONABLE_TAGS`, so `monitor-issues` sees it among an issue's parsed tags without dispatching anything on it. Being a pipeline tag, it is stripped by the parent-label carryover in `spawn_issue.sh` / `LabelApplicator.js`, so sub-issues and spawned issues never inherit it. `mark-split` adds it to the split parent (keeping it if already present), since a split parent is a tracking issue and must never be implemented. `Epic:fbca04` is one of `init-claude`'s default labels; existing repos get it through the per-repo migrations `arcanum/migrations/repos/1.2.0/001` (`repo`: creates the GitHub label only if missing, case-insensitively, never recoloring an existing one) and `002` (`local`: adds it to `.claude/state/init-claude-config.json` when that file exists and lacks it). Automation never picks up an Epic (#692). `monitor-issues` checks the tags it already parsed, before its actionable-tag dispatch: an Epic is logged as `Skipping #<id>: Epic`, pushed to neither the rewrite queue nor the `auto-fix-all` queue, and its state is still recorded. `/push-issue-to-queue` refuses an Epic id with `#<id> is an Epic — split it with /arcanum-split-issue` and still pushes the other ids. `auto-fix-all` checks the id at the front of the queue before spawning the `architect`, and pops an Epic with `Skipped #<id>: Epic (split it with /arcanum-split-issue)`. The last two both call `auto-fix-all/scripts/github.sh has-label <repo_path> <id> Epic` (case-insensitive; any non-zero exit counts as not an Epic, so a label-fetch failure never blocks the queue). `has-label` exits `0` when the label is present, `1` when the labels were fetched and none matches (or on a usage error), and `2` when the labels could not be determined (gh user setup, repo resolution or `gh issue view` failed). `enhance-issue` uses that distinction the other way round, to fail safe: it passes `--auto-key enhance-issue` to its next-step offer only on exit `1`, so neither an Epic nor a failed check ever auto-chains to `/discuss-issue` (see [Skill Finish](skill-finish.md#next-step-map)).

**`needs_input`** marks an issue that the autonomous `auto-fix-all` pipeline could not finish without an answer from the user (#1026). It is distinct from `question`, which is a human asking the agent. It is a **non-actionable** pipeline tag: it is in the tag tables (`arcanum/_lib/tags.sh`, `core/lib/utils/issue/Tags.js`) but not in `ACTIONABLE_TAGS`, and spawned issues never inherit it. `auto-fix-all` applies it (`auto-fix-all/steps/flag_needs_input.md`), right after writing the question under `## Blocking questions` in the issue body and before popping the id; which stops are flagged and how the issue is resumed are described in [Blocked issues in auto-fix-all](#blocked-issues-in-auto-fix-all). Queue entry removes it, and it blocks the auto-rewrite (see `created` above). `Needs Input:d93f0b` (the same colour as `Automated`, on purpose) is one of `init-claude`'s default labels. Existing repos get it through the pending per-repo migrations `arcanum/migrations/repos/2.8.0/001.sh` (`repo`: creates the GitHub label only if missing, matching case-insensitively, never editing an existing one) and `arcanum/migrations/repos/2.8.0/002.sh` (`local`: adds it to `.claude/state/init-claude-config.json` when that file exists and lacks it).

## Blocked issues in auto-fix-all

[Auto-fix-all](auto-fix-all-pipeline.md) never asks the user anything mid-queue. A stop that needs an answer is written onto the issue, the issue is labelled [`needs_input`](#issue-tags), and the queue moves on. The procedure is `auto-fix-all/steps/flag_needs_input.md`.

### Flagged stops

| Stop | Question written |
| --- | --- |
| Enhance or discuss ends `OUTCOME=needs-input` (a [genuine blocker](auto-fix-all-pipeline.md#genuine-blockers) or a failed step) | Each question the stage returned |
| A question is still unanswered when an issue resumes at plan, implement or monitor | The unanswered question |
| A PR closed without merging | Whether to reimplement or abandon the issue |
| `OUTCOME=blocked AGENT=` (a denied specialist dispatch, or a failed pipeline step) | The agent and the action |
| A denied stage dispatch, or a stage report with no `OUTCOME=` line | The stage |
| CI stuck or timed out | The checks and the matching config remedy; the PR stays open |

The enhance and discuss stages report `OUTCOME=needs-input`, not `OUTCOME=blocked`, which already means `blocked AGENT=`.

Not flagged:

- `spec-blocked` from the plan, fix or PR phase: the id is skipped, and no label changes. A declared spec that is not ready during enhance or discuss is flagged, as a genuine blocker.
- `/auto-resolve-issue` run directly, which asks the user.

### Where the question is written

The questions go in a `## Blocking questions` section of the issue body, with no extra comment. Each entry has the stage or cause, the PR number when there is one, the quoted question and an `Answer:` line. `arcanum/_lib/blocking_questions.sh` writes it: it inserts or merges into the one section, keeps existing answers and preserves the `**Spec hub:**` pointer. If the write fails, the questions are printed in the run output and the id is still skipped; if the label cannot be added, the final summary says so.

### Queue handling

A flagged id releases the working tree to the safe branch, is popped, and goes through the same `finish_on_empty_queue` and `clear_context` checks as a merged id. The final summary lists it as `needs input`, with the reason and the PR URL, if any. Issues blocked by a flagged one fail the "blocked by" gate when they reach the front, and are re-queued after it.

### Re-queuing

Nothing is retried automatically: a flagged id has left the queue.

1. The user answers after the `Answer:` line, or in a comment. Only comments by the repository owner or a collaborator count as answers (see [trusted input](auto-fix-all-pipeline.md#how-an-option-is-picked)).
2. The user re-queues with `/push-issue-to-queue`, `/auto-fix-all <ids>` or the `Ready for Work` label. Queue entry removes `Needs Input`.
3. The live issue body is read again. Answered questions move under `## Autonomous decisions` and the section is removed. Questions still unanswered are flagged again.
4. The issue [resumes from its current phase](auto-fix-all-pipeline.md#resume-from-phase), on the existing `issue-<id>` branch and PR.

For a closed PR, the answer "reimplement" discards the rejected branch before the issue resumes. To abandon the issue, nothing needs to be re-queued.

> Folded from spec `docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md` by #1019.

## Spec type labels

The spec-first split flow marks each issue it creates with a **type label** that records which kind of spec work the issue is. They are **not** pipeline tags: they are absent from `arcanum/_lib/tags.sh` and `core/lib/utils/issue/Tags.js`, so `monitor-issues`, the tag mutators and the actionable-tag dispatch never see them.

| Type key | Label | Colour |
| --- | --- | --- |
| `generation` | `Spec Generation` | `055961` |
| `enhancement` | `Spec Enhancement` | `0e7c86` |
| `implementation_split` | `Spec Split` | `1a9aa6` |
| `implementation` | `Spec Implementation` | `5fc4cf` |
| `fold` | `Spec Fold` | `a5e3e9` |

- **Permanent.** The split sets the label once, when it pushes the issue. Nothing removes or swaps it afterwards, and closed issues keep it.
- **Who carries which.** `Spec Implementation` goes only on implementation issues created by a Flow B or spec-driven split. Flow C issues, and their further-split sub-issues, carry none.
- **Never inherited.** Both spawn paths drop every type label from the parent's labels before copying the rest (in addition to the pipeline tags): `arcanum/_lib/spawn_issue_shell.sh` through `_is_spec_type_label`, and `LabelApplicator.js` through `SpecTypeLabels.isTypeLabel`. `Spawned` is still added.
- **Where the lists live.** `core/lib/utils/spec-hub/SpecTypeLabels.js` is the Node source of truth (`TYPES`, `labelFor`, `colorFor`, `isTypeLabel`, `typesOf`). Its bash twin is `arcanum/_lib/spec_type_labels.sh` (`SPEC_TYPE_LABEL_PAIRS`, `_is_spec_type_label`). A parity spec (`core/spec/lib/utils/spec-hub/SpecTypeLabelsShellParity_spec.js`) keeps the two, and the init-claude default lists, identical.
- **The applier.** `core/lib/utils/spec-hub/SpecTypeLabelApplier.js` applies a type label to an issue, creating the label on demand. It lists the repo's labels once per instance, matches the name ignoring case and reuses an existing spelling, never recolours or renames an existing label, then adds the label with `gh issue edit --add-label` (idempotent). It does not swallow `gh` failures: the caller's step is re-runnable. The split's post-push step is its caller.
- **Provisioning.** The five pairs are in `init-claude`'s default labels (`DEFAULT_LABEL_PAIRS` in `init-claude/scripts/lib/label_config.sh` and `core/lib/services/LabelConfig.js`), so new repos get them. Existing repos get them through the pending per-repo migrations `arcanum/migrations/repos/2.6.0/002.sh` (`repo`: creates only the missing labels, matching case-insensitively, never editing an existing one) and `arcanum/migrations/repos/2.6.0/003.sh` (`local`: adds each pair to `.claude/state/init-claude-config.json` when that file exists, leaving an existing same-name entry untouched).
- **No backfill.** Existing issues are never relabelled.

## Tag mutation primitives

`arcanum/_lib/tag_mutate.sh` exposes `tag_mutate_add_label <id> <repo_ref> <tag>` and `tag_mutate_remove_label <id> <repo_ref> <tag>`, which resolve the canonical tag name to a label via `arcanum/_lib/tags.sh`, fetch the issue's current labels to decide whether the mutation is a no-op, and otherwise call `gh issue edit --add-label`/`--remove-label` directly — no body fetch/splice/push round-trip. Both refuse to mutate `shipit`. `monitor-issues/scripts/github.sh remove-tag` and `auto-fix-all/scripts/github.sh add-tag`/`remove-tag` are thin CLI wrappers around this shared library — new skills needing to mutate issue tags should add their own thin wrapper rather than re-implementing the label lookup/fetch logic.

For the full per-skill call-site table (skill, step, entrypoint, tags added/removed), see [tag-mutations.md](../tag-mutations.md) — generated by `scripts/generate_tags_table.sh`, self-healing at every release via `scripts/bump-version.sh`.
