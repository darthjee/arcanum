import BranchCleanup from '../../../../lib/utils/git/BranchCleanup.js';
import { createRepoContextMock } from '../../../support/factories/repoContextFactory.js';

const REPO_PATH = '/fake/repo';
const USAGE = 'Usage: github.sh cleanup-branch <repo_path> <id>';
const DELETED = 'Deleted branch issue-5 (was def456).\n';

/**
 * Build the two fake collaborators of `cleanupBranch`, both recording
 * into one shared `calls` log so their relative order can be asserted.
 * Every `git` call succeeds (`branch -D` printing `DELETED`) unless its
 * joined argv contains one of `failOn`'s substrings.
 * @param {object} [opts] - behavior overrides.
 * @param {string[]} [opts.failOn] - argv substrings that should reject.
 * @param {Error} [opts.checkoutError] - makes `checkout` reject with it.
 * @returns {{calls: string[], execFileAsync: Function, safeBranch: object}} the fakes.
 */
function fakeDeps({ failOn = [], checkoutError } = {}) {
  const calls = [];
  const execFileAsync = jasmine.createSpy('execFileAsync').and.callFake(async (cmd, args, options) => {
    const joined = args.join(' ');

    calls.push(`${cmd} ${joined}`);
    expect(options).toEqual({ cwd: REPO_PATH });

    if (failOn.some((pattern) => joined.includes(pattern))) {
      throw new Error(`fake exec failure: git ${joined}`);
    }

    return { stdout: args[1] === '-D' ? DELETED : '', stderr: '' };
  });
  const safeBranch = {
    checkout: jasmine.createSpy('checkout').and.callFake(async () => {
      calls.push('safeBranch.checkout');
      if (checkoutError) throw checkoutError;

      return 'origin/develop';
    })
  };

  return { calls, execFileAsync, safeBranch };
}

describe('BranchCleanup', () => {
  function newBranchCleanup({ repoContext = createRepoContextMock({ repoPath: REPO_PATH }), ...deps } = {}) {
    return new BranchCleanup(repoContext, { ...fakeDeps(), ...deps });
  }

  describe('#cleanupBranch', () => {
    it('rejects when id is missing', async () => {
      const branchCleanup = newBranchCleanup();

      await expectAsync(branchCleanup.cleanupBranch()).toBeRejectedWithError(USAGE);
    });

    it('rejects when the context has no repoPath, without releasing anything', async () => {
      const { safeBranch, execFileAsync } = fakeDeps();
      const repoContext = createRepoContextMock({ repoPath: '' });
      const branchCleanup = newBranchCleanup({ repoContext, safeBranch, execFileAsync });

      await expectAsync(branchCleanup.cleanupBranch('5')).toBeRejectedWithError(USAGE);
      expect(safeBranch.checkout).not.toHaveBeenCalled();
      expect(execFileAsync).not.toHaveBeenCalled();
    });

    it('releases to the safe branch, then deletes the remote and local branch, in order', async () => {
      const deps = fakeDeps();
      const branchCleanup = newBranchCleanup(deps);

      await expectAsync(branchCleanup.cleanupBranch('5')).toBeResolvedTo(`BRANCH=origin/develop\n${DELETED}`);
      expect(deps.calls).toEqual([
        'safeBranch.checkout',
        'git push origin --delete issue-5',
        'git show-ref --verify --quiet refs/heads/issue-5',
        'git branch -D issue-5'
      ]);
    });

    it('propagates a release failure without deleting anything', async () => {
      const checkoutError = new Error('dirty tree');
      const deps = fakeDeps({ checkoutError });
      const branchCleanup = newBranchCleanup(deps);

      await expectAsync(branchCleanup.cleanupBranch('5')).toBeRejectedWith(checkoutError);
      expect(deps.execFileAsync).not.toHaveBeenCalled();
    });

    it('tolerates a failed remote branch delete', async () => {
      const deps = fakeDeps({ failOn: ['push origin --delete'] });
      const branchCleanup = newBranchCleanup(deps);

      await expectAsync(branchCleanup.cleanupBranch('5')).toBeResolvedTo(`BRANCH=origin/develop\n${DELETED}`);
    });

    it('skips the local delete when the branch does not exist', async () => {
      const deps = fakeDeps({ failOn: ['show-ref'] });
      const branchCleanup = newBranchCleanup(deps);

      await expectAsync(branchCleanup.cleanupBranch('5')).toBeResolvedTo('BRANCH=origin/develop\n');
      expect(deps.calls).not.toContain('git branch -D issue-5');
    });

    it('rejects when the local delete itself fails (not tolerated)', async () => {
      const deps = fakeDeps({ failOn: ['branch -D'] });
      const branchCleanup = newBranchCleanup(deps);

      await expectAsync(branchCleanup.cleanupBranch('5')).toBeRejected();
    });
  });
});
