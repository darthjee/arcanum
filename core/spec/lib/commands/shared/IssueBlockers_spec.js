import IssueBlockers from '../../../../lib/commands/shared/IssueBlockers.js';
import DispatchFailure from '../../../../lib/utils/errors/DispatchFailure.js';
import IssueClientFactory from '../../../../lib/utils/github/IssueClientFactory.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';

const REPO = 'darthjee/arcanum';

/**
 * @param {number} number - the blocker's issue number.
 * @param {string} state - `open` or `closed`.
 * @param {(string|null)} reason - its `state_reason`.
 * @param {string} [fullName] - its repository.
 * @returns {object} a REST blocker.
 */
const api = (number, state, reason, fullName = REPO) => ({
  number, state, state_reason: reason, repository: { full_name: fullName }
});

describe('IssueBlockers', () => {
  let getBlockedBy;
  let issueClient;
  let stderr;
  let resolveWithRef;
  let command;

  beforeEach(() => {
    getBlockedBy = jasmine.createSpy('getBlockedBy').and.resolveTo([]);
    stderr = { write: jasmine.createSpy('write') };
    resolveWithRef = jasmine.createSpy('resolveWithRef').and.resolveTo({ repo: REPO });

    const issueClientFactory = new IssueClientFactory();

    issueClient = spyOn(issueClientFactory, 'issueClient').and.returnValue({ getBlockedBy });
    command = new IssueBlockers({ repoPath: '/repo', resolveWithRef }, { issueClientFactory, stderr });
  });

  describe('#run', () => {
    it('prints only STATUS=ok when the issue has no blockers', async () => {
      expect(await command.run('10')).toEqual('STATUS=ok\n');
      expect(issueClient).toHaveBeenCalledWith('/repo');
      expect(getBlockedBy).toHaveBeenCalledWith('10');
    });

    it('prints one line per blocker in GitHub order, then STATUS=ok', async () => {
      getBlockedBy.and.resolveTo([
        api(1, 'closed', 'completed'),
        api(2, 'open', null),
        api(3, 'closed', 'not_planned'),
        api(4, 'closed', 'duplicate'),
        api(5, 'open', 'reopened'),
        api(6, 'open', null, 'other/repo')
      ]);

      expect(await command.run('10')).toEqual([
        'BLOCKER=1 STATE=closed REASON=completed SATISFIED=yes',
        'BLOCKER=2 STATE=open REASON= SATISFIED=no',
        'BLOCKER=3 STATE=closed REASON=not_planned SATISFIED=no',
        'BLOCKER=4 STATE=closed REASON=duplicate SATISFIED=no',
        'BLOCKER=5 STATE=open REASON=reopened SATISFIED=no',
        'BLOCKER=other/repo#6 STATE=open REASON= SATISFIED=no',
        'STATUS=ok',
        ''
      ].join('\n'));
      expect(stderr.write).not.toHaveBeenCalled();
    });

    it('fails with STATUS=failed on stdout, the reason on stderr, and exit 1 when the fetch fails', async () => {
      getBlockedBy.and.rejectWith(new Error('Error: could not fetch blockers of #10 from darthjee/arcanum'));

      const thrown = await captureRejection(command.run('10'));

      expect(thrown).toBeInstanceOf(DispatchFailure);
      expect(thrown.stdout).toEqual('STATUS=failed\n');
      expect(thrown.exitCode).toEqual(1);
      expect(stderr.write).toHaveBeenCalledWith('Error: could not fetch blockers of #10 from darthjee/arcanum\n');
    });

    it('fails when the repo origin cannot be resolved', async () => {
      resolveWithRef.and.rejectWith(new Error('no origin'));

      const thrown = await captureRejection(command.run('10'));

      expect(thrown.stdout).toEqual('STATUS=failed\n');
      expect(stderr.write).toHaveBeenCalledWith('no origin\n');
    });

    it('fails rather than report "no blockers" when the response is not a list', async () => {
      getBlockedBy.and.resolveTo({ message: 'Not Found' });

      const thrown = await captureRejection(command.run('10'));

      expect(thrown.stdout).toEqual('STATUS=failed\n');
    });

    [undefined, '', 'abc', '#10'].forEach((id) => {
      it(`fails with usage for the issue id ${JSON.stringify(id)}`, async () => {
        const thrown = await captureRejection(command.run(id));

        expect(thrown.stdout).toEqual('STATUS=failed\n');
        expect(stderr.write).toHaveBeenCalledWith('Usage: issue-blockers <repo_path> <issue_id>\n');
        expect(getBlockedBy).not.toHaveBeenCalled();
      });
    });

    it('never writes to GitHub (only getBlockedBy is called on the client)', async () => {
      const client = jasmine.createSpyObj('IssueClient', ['getBlockedBy', 'createIssue', 'updateIssue', 'addLabel', 'postComment']);

      client.getBlockedBy.and.resolveTo([api(1, 'open', null)]);
      issueClient.and.returnValue(client);

      await command.run('10');

      expect(client.createIssue).not.toHaveBeenCalled();
      expect(client.updateIssue).not.toHaveBeenCalled();
      expect(client.addLabel).not.toHaveBeenCalled();
      expect(client.postComment).not.toHaveBeenCalled();
    });
  });
});
