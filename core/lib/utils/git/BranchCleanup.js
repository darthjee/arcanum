import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const defaultExecFileAsync = promisify(execFile);

/**
 * Native equivalent of `github.sh cleanup-branch`'s local-git-only
 * branch teardown — extracted from `AutoFixAllGithub.js` (see
 * `docs/agents/plans/284-refactor-core-lib-autofixallgithub-js/`),
 * which now delegates to this class as a thin facade. Makes no GitHub
 * REST calls at all (no `fetch`/`githubToken` dependency), unlike
 * `core/lib/utils/github/PrOperations.js`'s `_deleteBranchRef`.
 */
class BranchCleanup {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context — the sole source of `repoPath` for
   *   `cleanupBranch`.
   * @param {object} deps - injectable collaborators.
   * @param {{checkout: () => Promise<string>}} deps.safeBranch - the
   *   release-to-safe-branch helper (`commands/shared/SafeBranch.js`),
   *   injected by the caller since `utils/` may not import from
   *   `commands/`.
   * @param {Function} [deps.execFileAsync] - promisified `execFile`.
   */
  constructor(repoContext, { safeBranch, execFileAsync = defaultExecFileAsync } = {}) {
    this._repoContext = repoContext;
    this._execFileAsync = execFileAsync;
    this._safeBranch = safeBranch;
  }

  /**
   * Native implementation of `github.sh cleanup-branch`, mirroring the
   * shell version's order: releases the working tree to the safe branch
   * (`safeBranch.checkout`), then deletes the issue's remote and local
   * `issue-<id>` branch. No `gh`/REST calls — plain `git`; local `main`
   * is never checked out or reset.
   *
   * The release comes first, so a dirty tracked-file working tree (or a
   * failed fetch/checkout) propagates uncaught before anything is
   * deleted. The remote delete tolerates failure (matching the shell's
   * `|| true`, e.g. when the remote branch is already gone) and the local
   * delete is skipped when the branch does not exist.
   * @param {string} id - the numeric issue id.
   * @returns {Promise<string>} `BRANCH=<safe branch>\n`, followed by
   *   `git branch -D`'s own stdout (`Deleted branch <branch> (was
   *   <sha>).`) when the local branch existed.
   */
  async cleanupBranch(id) {
    if (!this._repoContext?.repoPath || !id) {
      throw new Error('Usage: github.sh cleanup-branch <repo_path> <id>');
    }

    const branch = `issue-${id}`;
    const safeBranch = await this._safeBranch.checkout();

    await this._deleteRemoteBranch(branch);

    const deletedOutput = await this._deleteLocalBranch(branch);

    return `BRANCH=${safeBranch}\n${deletedOutput}`;
  }

  /**
   * @param {string} branch - the branch to delete on `origin`; failure
   *   is tolerated.
   * @returns {Promise<void>} resolves once attempted.
   */
  async _deleteRemoteBranch(branch) {
    try {
      await this._git(['push', 'origin', '--delete', branch]);
    } catch {
      // tolerate failure — matches the shell's `|| true`.
    }
  }

  /**
   * @param {string} branch - the local branch to delete.
   * @returns {Promise<string>} `git branch -D`'s stdout, or `''` when
   *   there is no such local branch.
   */
  async _deleteLocalBranch(branch) {
    try {
      await this._git(['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]);
    } catch {
      return '';
    }

    const { stdout } = await this._git(['branch', '-D', branch]);

    return stdout;
  }

  /**
   * @param {string[]} args - the `git` arguments.
   * @returns {Promise<{stdout: string, stderr: string}>} the result of
   *   running them in the target repo.
   */
  _git(args) {
    return this._execFileAsync('git', args, { cwd: this._repoContext.repoPath });
  }
}

export default BranchCleanup;
