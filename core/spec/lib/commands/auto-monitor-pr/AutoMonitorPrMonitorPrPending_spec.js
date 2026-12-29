import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import AutoMonitorPrMonitorPr from '../../../../lib/commands/auto-monitor-pr/AutoMonitorPrMonitorPr.js';
import RepoContext from '../../../../lib/context/RepoContext.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

const PR_NUMBER = '7';
const ISSUE_ID = '5';
const OWNER = 'darthjee';

describe('AutoMonitorPrMonitorPr#run — pending and addressed', () => {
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

  describe('pending', () => {
    it('prints "pending\\n" when there are no new comments', async () => {
      const command = createCommand();

      await expectAsync(command.run('--pr-number', PR_NUMBER)).toBeResolvedTo('pending\n');
    });

    it('prints "pending\\n" on a transient GitHub-call failure (newOwnerComments resolves null)', async () => {
      const prMonitor = {
        resolveState: jasmine.createSpy('resolveState').and.resolveTo(null),
        newOwnerComments: jasmine.createSpy('newOwnerComments').and.resolveTo(null),
        isShipit: jasmine.createSpy('isShipit'),
        addEyes: jasmine.createSpy('addEyes'),
        resolveAddressed: jasmine.createSpy('resolveAddressed')
      };
      const command = createCommand({ prMonitor });

      await expectAsync(command.run('--pr-number', PR_NUMBER)).toBeResolvedTo('pending\n');
    });
  });

  describe('processing -> addressed resolution', () => {
    it('swaps reactions and persists addressed/[":+1:"] on a fresh invocation (--issue-id shape), leaving other entries untouched', async () => {
      await seedStateFile(issueFile(), {
        pr_comments: [
          { id: 'IC_1', user: OWNER, url: 'https://x/1', state: 'processing', emojis: [':eyes:'] },
          { id: 'IC_2', user: OWNER, url: 'https://x/2', state: 'fetched', emojis: [] }
        ],
        last_comment_time: '2024-01-01T00:00:00Z'
      });
      const calls = [];
      const prMonitor = {
        resolveState: jasmine.createSpy('resolveState').and.resolveTo(null),
        newOwnerComments: jasmine.createSpy('newOwnerComments').and.resolveTo([]),
        isShipit: jasmine.createSpy('isShipit'),
        addEyes: jasmine.createSpy('addEyes'),
        resolveAddressed: jasmine.createSpy('resolveAddressed').and.callFake(async (id) => calls.push(id))
      };
      const command = createCommand({ prMonitor });

      await expectAsync(command.run('--pr-number', PR_NUMBER, '--issue-id', ISSUE_ID)).toBeResolvedTo('pending\n');

      expect(calls).toEqual(['IC_1']);

      const finalState = await readStateFile(issueFile());

      expect(finalState.pr_comments).toEqual([
        { id: 'IC_1', user: OWNER, url: 'https://x/1', state: 'addressed', emojis: [':+1:'] },
        { id: 'IC_2', user: OWNER, url: 'https://x/2', state: 'fetched', emojis: [] }
      ]);
    });

    it('swaps reactions and persists addressed/[":+1:"] on a fresh invocation (legacy shape)', async () => {
      await seedStateFile(legacyFile(), {
        pr_comments: [{ id: 'IC_1', user: OWNER, url: 'https://x/1', state: 'processing', emojis: [':eyes:'] }],
        last_comment_time: '2024-01-01T00:00:00Z'
      });
      const calls = [];
      const prMonitor = {
        resolveState: jasmine.createSpy('resolveState').and.resolveTo(null),
        newOwnerComments: jasmine.createSpy('newOwnerComments').and.resolveTo([]),
        isShipit: jasmine.createSpy('isShipit'),
        addEyes: jasmine.createSpy('addEyes'),
        resolveAddressed: jasmine.createSpy('resolveAddressed').and.callFake(async (id) => calls.push(id))
      };
      const command = createCommand({ prMonitor });

      await expectAsync(command.run('--pr-number', PR_NUMBER)).toBeResolvedTo('pending\n');

      expect(calls).toEqual(['IC_1']);

      const finalState = await readStateFile(legacyFile());

      expect(finalState.pr_comments).toEqual([{ id: 'IC_1', user: OWNER, url: 'https://x/1', state: 'addressed', emojis: [':+1:'] }]);
    });
  });

});
