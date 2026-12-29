import AutoMonitorPrMonitorPr from '../../../../lib/commands/auto-monitor-pr/AutoMonitorPrMonitorPr.js';
import RepoContext from '../../../../lib/context/RepoContext.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

const PR_NUMBER = '7';
const OWNER = 'darthjee';

describe('AutoMonitorPrMonitorPr#run — push_current_branch', () => {
  let repoPath;
  let repoContext;

  beforeEach(async () => {
    repoPath = await createTempDir('arcanum-core-monitor-pr-spec-');
    repoContext = new RepoContext({ repoPath });
  });

  afterEach(async () => {
    await removeTempDir(repoPath);
  });

  /**
   * @param {object} [overrides] - collaborator overrides.
   * @returns {AutoMonitorPrMonitorPr} the assembled command instance.
   */
  function createCommand(overrides = {}) {
    const {
      githubToken = { ghUser: jasmine.createSpy('ghUser').and.resolveTo(OWNER) },
      gitClient = { pushCurrentBranch: jasmine.createSpy('pushCurrentBranch').and.resolveTo(undefined) },
      prMonitor = {
        resolveState: jasmine.createSpy('resolveState').and.resolveTo(null),
        newOwnerComments: jasmine.createSpy('newOwnerComments').and.resolveTo([]),
        isShipit: jasmine.createSpy('isShipit').and.returnValue(false),
        addEyes: jasmine.createSpy('addEyes').and.resolveTo(undefined),
        resolveAddressed: jasmine.createSpy('resolveAddressed').and.resolveTo(undefined)
      },
      ...rest
    } = overrides;

    return new AutoMonitorPrMonitorPr(repoContext, { githubToken, gitClient, prMonitor, ...rest });
  }

  describe('push_current_branch', () => {
    it('best-effort pushes the current branch before polling', async () => {
      const gitClient = { pushCurrentBranch: jasmine.createSpy('pushCurrentBranch').and.resolveTo(undefined) };
      const command = createCommand({ gitClient });

      await command.run('--pr-number', PR_NUMBER);

      expect(gitClient.pushCurrentBranch).toHaveBeenCalled();
    });

    it('still resolves with its normal output when the push refuses a detached HEAD', async () => {
      const gitClient = {
        pushCurrentBranch: jasmine.createSpy('pushCurrentBranch')
          .and.rejectWith(new Error('refusing to push: no current branch (detached HEAD?)'))
      };
      const command = createCommand({ gitClient });

      await expectAsync(command.run('--pr-number', PR_NUMBER)).toBeResolvedTo('pending\n');
      expect(gitClient.pushCurrentBranch).toHaveBeenCalled();
    });

    it('still resolves with its normal output when git push fails', async () => {
      const gitClient = {
        pushCurrentBranch: jasmine.createSpy('pushCurrentBranch').and.rejectWith(new Error('non-fast-forward'))
      };
      const command = createCommand({ gitClient });

      await expectAsync(command.run('--pr-number', PR_NUMBER)).toBeResolvedTo('pending\n');
    });
  });
});
