import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import AutoMonitorPrMonitorPr from '../../../../lib/commands/auto-monitor-pr/AutoMonitorPrMonitorPr.js';
import RepoContext from '../../../../lib/context/RepoContext.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

const USAGE = 'Usage: monitor_pr.sh <repo_path> --pr-number <pr_number> [--issue-id <id>]';
const PR_NUMBER = '7';
const ISSUE_ID = '5';
const OWNER = 'darthjee';

describe('AutoMonitorPrMonitorPr#run', () => {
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
   * @returns {string} the legacy per-PR comments-state file's path.
   */
  function legacyFile() {
    return path.join(repoPath, '.claude', 'state', `auto-monitor-pr-${PR_NUMBER}-comments.json`);
  }

  /**
   * @returns {string} the `issue-<id>.json` state file's path.
   */
  function issueFile() {
    return path.join(repoPath, '.claude', 'state', `issue-${ISSUE_ID}.json`);
  }

  /**
   * @param {string} file - the state file to seed.
   * @param {object} content - the JSON content to write.
   * @returns {Promise<void>} resolves once written.
   */
  async function seedStateFile(file, content) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(content));
  }

  /**
   * @param {string} file - the state file to read.
   * @returns {Promise<object|null>} the parsed content, or `null` when
   *   the file doesn't exist.
   */
  async function readStateFile(file) {
    try {
      return JSON.parse(await readFile(file, 'utf8'));
    } catch {
      return null;
    }
  }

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

  describe('usage errors', () => {
    it('rejects when --pr-number is missing', async () => {
      const command = createCommand();

      await expectAsync(command.run('--issue-id', ISSUE_ID)).toBeRejectedWithError(USAGE);
    });

    it('rejects when --pr-number is given but empty', async () => {
      const command = createCommand();

      await expectAsync(command.run('--pr-number', '')).toBeRejectedWithError(USAGE);
    });

    it('rejects on an unrecognized flag', async () => {
      const command = createCommand();

      await expectAsync(command.run('--bogus', 'x')).toBeRejectedWithError(USAGE);
    });

    it('accepts and strips a leading "#" from --pr-number', async () => {
      const prMonitor = {
        resolveState: jasmine.createSpy('resolveState').and.resolveTo('closed'),
        newOwnerComments: jasmine.createSpy('newOwnerComments'),
        isShipit: jasmine.createSpy('isShipit'),
        addEyes: jasmine.createSpy('addEyes'),
        resolveAddressed: jasmine.createSpy('resolveAddressed')
      };
      const command = createCommand({ prMonitor });

      await expectAsync(command.run('--pr-number', `#${PR_NUMBER}`)).toBeResolvedTo('closed\n');
      expect(prMonitor.resolveState).toHaveBeenCalledWith(PR_NUMBER, OWNER);
    });
  });

  describe('merged', () => {
    it('prints "merged\\n" and deletes the issue-state file (--issue-id shape)', async () => {
      await seedStateFile(issueFile(), { pr_comments: [], last_comment_time: '1970-01-01T00:00:00Z' });
      const prMonitor = {
        resolveState: jasmine.createSpy('resolveState').and.resolveTo('merged'),
        newOwnerComments: jasmine.createSpy('newOwnerComments'),
        isShipit: jasmine.createSpy('isShipit'),
        addEyes: jasmine.createSpy('addEyes'),
        resolveAddressed: jasmine.createSpy('resolveAddressed')
      };
      const command = createCommand({ prMonitor });

      await expectAsync(command.run('--pr-number', PR_NUMBER, '--issue-id', ISSUE_ID)).toBeResolvedTo('merged\n');
      await expectAsync(readStateFile(issueFile())).toBeResolvedTo(null);
    });

    it('prints "merged\\n" and deletes the legacy per-PR file (no --issue-id)', async () => {
      await seedStateFile(legacyFile(), { pr_comments: [], last_comment_time: '1970-01-01T00:00:00Z' });
      const prMonitor = {
        resolveState: jasmine.createSpy('resolveState').and.resolveTo('merged'),
        newOwnerComments: jasmine.createSpy('newOwnerComments'),
        isShipit: jasmine.createSpy('isShipit'),
        addEyes: jasmine.createSpy('addEyes'),
        resolveAddressed: jasmine.createSpy('resolveAddressed')
      };
      const command = createCommand({ prMonitor });

      await expectAsync(command.run('--pr-number', PR_NUMBER)).toBeResolvedTo('merged\n');
      await expectAsync(readStateFile(legacyFile())).toBeResolvedTo(null);
    });
  });

  describe('closed', () => {
    it('prints "closed\\n"', async () => {
      const prMonitor = {
        resolveState: jasmine.createSpy('resolveState').and.resolveTo('closed'),
        newOwnerComments: jasmine.createSpy('newOwnerComments'),
        isShipit: jasmine.createSpy('isShipit'),
        addEyes: jasmine.createSpy('addEyes'),
        resolveAddressed: jasmine.createSpy('resolveAddressed')
      };
      const command = createCommand({ prMonitor });

      await expectAsync(command.run('--pr-number', PR_NUMBER)).toBeResolvedTo('closed\n');
    });
  });

});
