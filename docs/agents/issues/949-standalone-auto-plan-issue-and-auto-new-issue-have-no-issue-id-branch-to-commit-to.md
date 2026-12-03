# Issue: Standalone auto-plan-issue and auto-new-issue have no issue-<id> branch to commit to

## Description
`/auto-plan-issue <id>` and `/auto-new-issue` run on their own have no `issue-<id>` branch to commit to. They are not nested from `/discuss-issue`, `/plan-issue`, `/auto-resolve-issue` or `/auto-fix-all`, which all run `checkout_from_main.sh` first. The repo sits on the safe branch (detached `origin/main`), so `commit_plan.sh` / `commit_issue.sh` would commit on a detached HEAD.

Related: #947 (closed). On a detached HEAD, the push helpers now refuse safely before staging anything.

## Problem
Since #947 (closed), `push_current_branch` refuses safely on a detached HEAD, but the standalone skills still cannot do their job. Standalone `/auto-plan-issue` fails even earlier: the issue file usually exists only on `issue-<id>` (where `discuss-issue` committed it), so `resolve_plan_paths.sh` cannot find it from the safe branch.

## Expected Behavior
Run from the detached safe branch, `/auto-plan-issue <id>` and `/auto-new-issue` check out `issue-<id>` themselves (reused and merged with `origin/main`). They then commit and push there. At the end, they return to the safe branch, or `auto-plan-issue` hands off via `auto_next.sh`. Nested runs behave exactly as today.

## Solution
Both skills bootstrap the branch themselves with `auto-fix-all/scripts/checkout_from_main.sh "$REPO_PATH" <id>`, the same way `auto-fix-issue` (Step 1) and `plan-issue` already do.

- **Always run it, nested or not.** The script is idempotent (it reuses `issue-<id>` and merges `origin/main`; when a nested caller has just done the same, that merge is a no-op). This mirrors `auto-fix-issue`, which also re-runs it unconditionally. No "am I standalone?" detection is needed: neither `NESTED=true` (missing on the `discuss-issue` handoff path, which invokes a top-level `/auto-plan-issue` while already on `issue-<id>`) nor a detached-HEAD check.
- **`STATUS=conflict` handling** is copied from `plan-issue`/`discuss-issue`. Dispatch the responsible specialist(s), or resolve it as architect, using `auto-resolve-issue/steps/handle_comment.md`'s "Choosing the responsible agent(s)". Then `git -C "$REPO_PATH" add` + `git -C "$REPO_PATH" commit` with no message. There is no user interaction. If it cannot be resolved, **fail with** `checkout_from_main.sh (merge conflict)`.
- A non-zero exit (e.g. a dirty working tree blocking `git checkout`) → **fail with** `checkout_from_main.sh`.

### `/auto-plan-issue`
- New first step, **before** `resolve_plan_paths.sh`, so the issue file committed on `issue-<id>` is visible. With no numeric id there is nothing to check out, so the existing `resolve_plan_paths.sh` failure applies.
- Nothing changes at the end: `auto_next.sh` already pushes the plan, marks `Ready`, and then either chains or releases to the safe branch when HEAD is `issue-<id>`. That check now passes for standalone runs too.

### `/auto-new-issue`
- **Numeric id given:** check out first, **before** `resolve_id_and_file.sh`, so a file already committed on `issue-<id>` correctly yields `STATUS=existing`.
- **`STATUS=missing_id`:** the branch can only be named after minting. So the order is: draft → `github.sh create` (mint, body written to GitHub) → `checkout_from_main.sh` with the new `ID` → `commit_issue.sh`. If the checkout fails after minting, **fail with** `checkout_from_main.sh` with `--issue <ID>`. Nothing is lost: the GitHub issue already has the canonical body, and the local file stays on disk (untracked files survive the checkout).
- **Release at the end:** on a top-level run (no `NESTED=true`), every exit after the checkout (success, `STATUS=existing`, failed) ends with `arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"`, like `discuss-issue`. Nested runs never release, because the caller owns the branch.

### Scope
- In scope: `auto-plan-issue/steps/run.md`, `auto-new-issue/steps/run.md`, `auto-new-issue/steps/commit_and_sync.md`, and the architecture docs describing which skills bootstrap the branch (`docs/agents/architecture/branch-bootstrap-and-merge-conflicts.md`, `skill-finish.md` where relevant).
- Out of scope: `auto-fix-issue` and `plan-issue` (they already bootstrap), `auto-rewrite-issue` (does not commit), and running skills in the user's main checkout instead of a worktree (a general concern, not specific to this issue).
- No new script: the change reuses `checkout_from_main.sh` and `checkout_safe_branch.sh` as cross-skill references.

### Edge cases
- `issue-<id>` exists only on the remote: handled by `checkout_from_main.sh` (creates a tracking branch).
- `PLAN_EXISTS=true` / `STATUS=existing`: these early exits now happen after the checkout. `auto-plan-issue`'s early exit should go through the same release as its normal top-level end (release to the safe branch when not chaining). `auto-new-issue` releases per the rule above.
- Dirty tracked working tree: `checkout_from_main.sh` fails → failed exit, nothing staged.

### Backward compatibility
Nested callers (`auto-resolve-issue`, `auto-fix-all`, `discuss-issue`'s plan-it path) are already on `issue-<id>`, so the re-run is a no-op fetch + merge. Their contract does not change, and nested runs still never release the branch.

### Testing strategy
- `checkout_from_main.sh` and `checkout_safe_branch.sh` already have their own specs. No script behavior changes.
- Skill-doc changes are verified by `skill-reviewer` (cross-skill script calls resolved relative to the right folder, `REPO_PATH` threaded, every new exit covered by a closing report).
- Manual check: run `/auto-plan-issue <id>` and `/auto-new-issue #<id>` from the detached safe branch. Each should commit and push on `issue-<id>` and end back on the safe branch (unless `auto-plan-issue` chains).

### Migration / interaction
- No per-repo migration is needed: no config or file shape changes.
- No script-driven interaction: both skills are autonomous and never prompt.

## Benefits
- Standalone `/auto-plan-issue` and `/auto-new-issue` work without a pipeline skill having prepared the branch.
- All committing skills use the same branch bootstrap (`checkout_from_main.sh`), with no standalone/nested special-casing.
