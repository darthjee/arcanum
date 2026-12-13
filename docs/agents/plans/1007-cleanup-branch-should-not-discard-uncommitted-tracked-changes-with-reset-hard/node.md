# Node Plan: cleanup-branch should not discard uncommitted tracked changes with reset --hard

Main plan: [plan.md](plan.md)

## Shared contracts

This plan produces the native side of the `cleanup-branch` contract in [plan.md](plan.md#shared-contracts) and must match the shell `cmd_cleanup_branch` byte for byte (stdout, stderr, exit code).

## Implementation Steps

### Step 1 — Compose SafeBranch in BranchCleanup

In `core/lib/utils/git/BranchCleanup.js`:

- Add an injectable `safeBranch` dep (default `new SafeBranch(repoContext)` from `core/lib/commands/shared/SafeBranch.js`), next to `execFileAsync`, following the pattern in `ResolveAndFetch.js` / `AutoPlanIssueAutoNext.js`.
- `cleanupBranch(id)`:
  1. Keep the usage check.
  2. `const branch = await this._safeBranch.checkout()`: the dirty-tree Error propagates uncaught (same hard-failure contract as `SafeBranch#run`), before anything is deleted.
  3. `git push origin --delete issue-<id>`, failure swallowed (unchanged).
  4. `git show-ref --verify --quiet refs/heads/issue-<id>`. Only if it succeeds, run `git branch -D issue-<id>` and capture its stdout.
  5. Return `BRANCH=${branch}\n` + the `branch -D` stdout (or `''`).
- Drop the `git checkout main` / `git reset --hard origin/main` calls.
- Rewrite the JSDoc to describe the new sequence and stdout. In `core/lib/commands/auto-fix-all/AutoFixAllGithub.js`, update any doc comment that still mentions switching to `main`/resetting.

Check whether the dispatcher entry for `auto-fix-all-github-cleanup-branch` in `core/lib/core/commands.js` needs extra `needs`/env (e.g. HOME for `RepoConfig`'s config chain, like the `checkout-safe-branch` entry at line ~324) and mirror it.

### Step 2 — Specs

- `core/spec/lib/utils/git/BranchCleanup_spec.js`, with an injected fake `safeBranch` and `execFileAsync`:
  - call order: `safeBranch.checkout` → `push --delete` → `show-ref` → `branch -D`;
  - the returned stdout is `BRANCH=<b>\n` + the `branch -D` stdout;
  - when `checkout` rejects (dirty tree), the error propagates and no `push`/`branch -D` call happens;
  - `push --delete` failure is tolerated;
  - `show-ref` failure (local branch absent) skips `branch -D` and returns just `BRANCH=<b>\n`;
  - usage error unchanged.
- `core/spec/bin/autoFixAllGithubParity/cleanup_branch_spec.js`:
  - Clean case: the predicted stdout becomes `BRANCH=origin/main\nDeleted branch issue-9 (was <issueSha>).\n` for each side. Both repos end detached at `origin/main` (`git branch --show-current` is empty, `HEAD` equals `origin/main`), with `issue-9` gone locally and on the remote.
  - New dirty case: on `issue-9`, modify a tracked file without committing. Shell and native both exit `1` with identical stderr containing the shared dirty-tree message and empty stdout. The modification is still present, `issue-9` still exists locally and on the remote, and HEAD is still `issue-9`.
  - Optional: a "local branch absent" case.
- `core/spec/docker/gitRemote_spec.js` (`auto-fix-all-github-cleanup-branch`): keep the existing check, and adjust `dispatchArgs`/needs if Step 1 changed them. `core/spec/docker/autoFixAllGithub_spec.js`, `core/spec/lib/commands/auto-fix-all/AutoFixAllGithubPrAndBranch_spec.js` and `core/spec/support/factories/*`: update any expectation about `checkout main`/`reset --hard` or ending on `main`.

## Files to Change

- `core/lib/utils/git/BranchCleanup.js` — compose `SafeBranch`, new sequence, new stdout, JSDoc.
- `core/lib/commands/auto-fix-all/AutoFixAllGithub.js` — doc comment only, if it mentions `main`/reset.
- `core/lib/core/commands.js` — only if the command entry needs config/HOME access for `RepoConfig`.
- `core/spec/lib/utils/git/BranchCleanup_spec.js` — rewritten unit specs.
- `core/spec/bin/autoFixAllGithubParity/cleanup_branch_spec.js` — clean case updated, dirty case added.
- `core/spec/docker/gitRemote_spec.js`, `core/spec/docker/autoFixAllGithub_spec.js`, `core/spec/lib/commands/auto-fix-all/AutoFixAllGithubPrAndBranch_spec.js`, `core/spec/support/factories/autoFixAllGithub.js` — adjust expectations where they assume `main`/reset.

## CI Checks

- `core/`: `make core-lint` and `make core-test` (CI jobs: `checks`, `test`).
- Docker parity: `make docker-parity`.

## Notes

- The parity spec fixture repos (`createGitFixtureRepo`) have no arcanum config, so the safe branch resolves to the default `origin/main` on both sides.
- `arcanum/_lib/migration-status.json` keeps `auto-fix-all-github-cleanup-branch` as `docker`; no change expected.
