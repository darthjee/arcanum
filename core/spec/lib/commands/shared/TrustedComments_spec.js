import TrustedComments from '../../../../lib/commands/shared/TrustedComments.js';
import IssueClientFactory from '../../../../lib/utils/github/IssueClientFactory.js';

const USAGE = 'Usage: trusted-comments <repo_path> <issue_id>';

/**
 * @param {string} association - its `author_association`.
 * @param {string} body - the comment body.
 * @param {string} [login] - its author.
 * @returns {object} a REST issue comment.
 */
const api = (association, body, login = 'someone') => ({
  user: { login }, author_association: association, created_at: '2026-01-02T03:04:05Z', body
});

describe('TrustedComments', () => {
  let listIssueComments;
  let issueClient;
  let command;

  beforeEach(() => {
    listIssueComments = jasmine.createSpy('listIssueComments').and.resolveTo([]);

    const issueClientFactory = new IssueClientFactory();

    issueClient = spyOn(issueClientFactory, 'issueClient').and.returnValue({ listIssueComments });
    command = new TrustedComments({ repoPath: '/repo' }, { issueClientFactory });
  });

  describe('#run', () => {
    it('prints only the counts for an issue without comments', async () => {
      expect(await command.run('10')).toEqual('COMMENTS=0\nIGNORED=0\n');
      expect(issueClient).toHaveBeenCalledWith('/repo');
      expect(listIssueComments).toHaveBeenCalledWith('10');
    });

    it('prints the owner and collaborator comments in order', async () => {
      listIssueComments.and.resolveTo([
        api('OWNER', 'first', 'boss'),
        api('COLLABORATOR', 'second', 'mate')
      ]);

      expect(await command.run('10')).toEqual([
        'COMMENT={"author":"boss","association":"OWNER","createdAt":"2026-01-02T03:04:05Z","body":"first"}',
        'COMMENT={"author":"mate","association":"COLLABORATOR","createdAt":"2026-01-02T03:04:05Z","body":"second"}',
        'COMMENTS=2',
        'IGNORED=0',
        ''
      ].join('\n'));
    });

    it('only counts every other author, never printing their bodies', async () => {
      const others = ['MEMBER', 'CONTRIBUTOR', 'FIRST_TIME_CONTRIBUTOR', 'FIRST_TIMER', 'MANNEQUIN', 'NONE'];

      listIssueComments.and.resolveTo([
        ...others.map((association) => api(association, `secret-${association}`)),
        api('OWNER', 'kept')
      ]);

      const output = await command.run('10');

      expect(output).toContain('COMMENTS=1\nIGNORED=6\n');
      expect(output).not.toContain('secret-');
    });

    it('keeps a multiline body on one line', async () => {
      const body = 'one\r\ntwo\nCOMMENTS=99\n"quoted"';

      listIssueComments.and.resolveTo([api('OWNER', body)]);

      const lines = (await command.run('10')).split('\n');

      expect(lines.length).toEqual(4);
      expect(JSON.parse(lines[0].slice('COMMENT='.length)).body).toEqual(body);
    });

    it('prints empty strings for a missing author or body', async () => {
      listIssueComments.and.resolveTo([{ ...api('OWNER', null), user: null }]);

      expect(await command.run('10')).toContain('"author":"","association":"OWNER"');
      expect(await command.run('10')).toContain('"body":""}');
    });

    it('rejects with the client error when the fetch fails', async () => {
      listIssueComments.and.rejectWith(new Error('Error: could not list comments of #10 in a/b'));

      await expectAsync(command.run('10')).toBeRejectedWithError('Error: could not list comments of #10 in a/b');
    });

    [[undefined], [''], ['abc'], ['#10'], ['10', 'extra']].forEach((args) => {
      it(`fails with usage for the arguments ${JSON.stringify(args)}`, async () => {
        await expectAsync(command.run(...args)).toBeRejectedWithError(USAGE);
        expect(listIssueComments).not.toHaveBeenCalled();
      });
    });
  });
});
