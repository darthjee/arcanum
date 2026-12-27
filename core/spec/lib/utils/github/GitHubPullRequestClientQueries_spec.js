import GitHubPullRequestClient from '../../../../lib/utils/github/GitHubPullRequestClient.js';
import { newFocusedClient, REPO, TOKEN } from '../../../support/factories/githubClient.js';

const newClient = (fetchFn, git) => newFocusedClient(GitHubPullRequestClient, fetchFn, { git });

describe('GitHubPullRequestClient (pull request queries)', () => {
  describe('#getPr', () => {
    it('requests the head-filtered, all-states pulls listing with the auth header', async () => {
      const pull = { number: 7, state: 'open' };
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => [pull] });
      const client = newClient(fetchFn);

      const result = await client.getPr('issue-5');

      expect(fetchFn).toHaveBeenCalledWith(
        `https://api.github.com/repos/${REPO}/pulls?head=darthjee:issue-5&state=all`,
        jasmine.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
      );
      expect(result).toEqual(pull);
    });

    it('throws the not-found error when the response is not ok', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: false });
      const client = newClient(fetchFn);

      await expectAsync(client.getPr('issue-5')).toBeRejectedWithError(
        'Error: no pull request found for the current branch on darthjee/arcanum'
      );
    });

    it('throws the not-found error when no pull matches', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => [] });
      const client = newClient(fetchFn);

      await expectAsync(client.getPr('issue-5')).toBeRejectedWithError(
        'Error: no pull request found for the current branch on darthjee/arcanum'
      );
    });

    it('throws the not-found error when fetch itself rejects (e.g. timeout)', async () => {
      const fetchFn = jasmine.createSpy().and.rejectWith(new Error('timeout'));
      const client = newClient(fetchFn);

      await expectAsync(client.getPr('issue-5')).toBeRejectedWithError(
        'Error: no pull request found for the current branch on darthjee/arcanum'
      );
    });
  });

  describe('#findOpenPr', () => {
    const failureMessage = `Error: could not look up the open pull request for branch issue-5 on ${REPO}`;
    const newPull = ({ number = 7, ref = 'issue-5', headId = 1, baseId = 1, draft = false } = {}) => ({
      number,
      draft,
      state: 'open',
      head: { ref, repo: { id: headId } },
      base: { repo: { id: baseId } }
    });
    const respondingWith = (body) => jasmine.createSpy().and.resolveTo({ ok: true, json: async () => body });
    const find = (body) => newClient(respondingWith(body)).findOpenPr('issue-5');

    it('requests the head-filtered, open-state pulls listing with the auth header', async () => {
      const fetchFn = respondingWith([]);

      await newClient(fetchFn).findOpenPr('issue-5');

      expect(fetchFn).toHaveBeenCalledOnceWith(
        `https://api.github.com/repos/${REPO}/pulls?head=darthjee:issue-5&state=open`,
        jasmine.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
      );
    });

    it('encodes the branch name', async () => {
      const fetchFn = respondingWith([]);

      await newClient(fetchFn).findOpenPr('feature/a&b');

      expect(fetchFn.calls.mostRecent().args[0])
        .toEqual(`https://api.github.com/repos/${REPO}/pulls?head=darthjee:feature%2Fa%26b&state=open`);
    });

    it('returns an open pull request', async () => {
      await expectAsync(find([newPull()])).toBeResolvedTo(newPull());
    });

    it('returns a draft pull request', async () => {
      await expectAsync(find([newPull({ draft: true })])).toBeResolvedTo(newPull({ draft: true }));
    });

    it('returns a match that is not first in the response', async () => {
      const pulls = [newPull({ number: 6, headId: 2 }), newPull({ number: 7 }), newPull({ number: 8 })];

      await expectAsync(find(pulls)).toBeResolvedTo(newPull({ number: 7 }));
    });

    const nonMatches = {
      'a fork pull request': [newPull({ headId: 2 })],
      'a deleted head repository': [{ ...newPull(), head: { ref: 'issue-5', repo: null } }],
      'another head branch': [newPull({ ref: 'issue-50' })],
      'a null entry': [null],
      'an entry with no head': [{ base: { repo: { id: 1 } } }],
      'an entry with no head repository': [{ head: { ref: 'issue-5' }, base: { repo: { id: 1 } } }],
      'an entry with no base': [{ head: { ref: 'issue-5', repo: { id: 1 } } }],
      'an entry with no base repository': [{ head: { ref: 'issue-5', repo: { id: 1 } }, base: {} }],
      'ids missing on both sides': [{ head: { ref: 'issue-5', repo: {} }, base: { repo: {} } }],
      'ids null on both sides': [newPull({ headId: null, baseId: null })],
      'an empty array': []
    };

    Object.entries(nonMatches).forEach(([label, pulls]) => {
      it(`resolves to null for ${label}`, async () => {
        await expectAsync(find(pulls)).toBeResolvedTo(null);
      });
    });

    const failures = {
      'the response is not ok': () => Promise.resolve({ ok: false }),
      'fetch itself rejects': () => Promise.reject(new Error('timeout')),
      'the body is unparseable': () => Promise.resolve({ ok: true, json: async () => JSON.parse('{') }),
      'the body is not an array': () => Promise.resolve({ ok: true, json: async () => ({}) }),
      'the body is null': () => Promise.resolve({ ok: true, json: async () => null })
    };

    Object.entries(failures).forEach(([label, fetchFn]) => {
      it(`rejects when ${label}`, async () => {
        await expectAsync(newClient(fetchFn).findOpenPr('issue-5')).toBeRejectedWithError(failureMessage);
      });
    });
  });

  describe('#getPrState', () => {
    it('requests the pull request and returns its raw object', async () => {
      const pull = { number: 7, state: 'closed', merged: true, merged_at: '2024-01-01T00:00:00Z' };
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => pull });
      const client = newClient(fetchFn);

      const result = await client.getPrState(7);

      expect(fetchFn).toHaveBeenCalledWith(
        `https://api.github.com/repos/${REPO}/pulls/7`,
        jasmine.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
      );
      expect(result).toEqual(pull);
    });

    it('throws when the response is not ok', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: false });
      const client = newClient(fetchFn);

      await expectAsync(client.getPrState(7)).toBeRejectedWithError(
        `Error: could not fetch pull request #7 from ${REPO}`
      );
    });
  });

  describe('.prStateLabel', () => {
    it('returns OPEN for an open, unmerged pull request', () => {
      expect(GitHubPullRequestClient.prStateLabel({ state: 'open', merged: false, merged_at: null })).toEqual('OPEN');
    });

    it('returns MERGED for a merged pull request, even though its raw state is "closed"', () => {
      expect(GitHubPullRequestClient.prStateLabel({ state: 'closed', merged: true, merged_at: '2024-01-01T00:00:00Z' }))
        .toEqual('MERGED');
    });

    it('returns CLOSED for a closed, unmerged pull request', () => {
      expect(GitHubPullRequestClient.prStateLabel({ state: 'closed', merged: false, merged_at: null })).toEqual('CLOSED');
    });
  });

  describe('#getPrHeadSha', () => {
    it('requests the pull request and returns its head sha', async () => {
      const pull = { number: 7, head: { sha: 'abc123' } };
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => pull });
      const client = newClient(fetchFn);

      const result = await client.getPrHeadSha(7);

      expect(fetchFn).toHaveBeenCalledWith(
        `https://api.github.com/repos/${REPO}/pulls/7`,
        jasmine.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
      );
      expect(result).toEqual('abc123');
    });

    it('throws when the response is not ok', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: false });
      const client = newClient(fetchFn);

      await expectAsync(client.getPrHeadSha(7)).toBeRejectedWithError(
        `Error: could not fetch pull request #7 from ${REPO}`
      );
    });

    it('throws when the response has no head.sha', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => ({ number: 7 }) });
      const client = newClient(fetchFn);

      await expectAsync(client.getPrHeadSha(7)).toBeRejectedWithError(
        `Error: could not resolve head commit for pull request #7 in ${REPO}`
      );
    });
  });

  describe('#getPrCommits', () => {
    it('requests the pull request\'s commits with the auth header', async () => {
      const commits = [{ commit: { author: { name: 'Alice', email: 'alice@x.com' } } }];
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => commits });
      const client = newClient(fetchFn);

      const result = await client.getPrCommits(7);

      expect(fetchFn).toHaveBeenCalledWith(
        `https://api.github.com/repos/${REPO}/pulls/7/commits?per_page=100`,
        jasmine.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
      );
      expect(result).toEqual(commits);
    });

    it('normalizes a malformed (non-array) response to []', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => ({}) });
      const client = newClient(fetchFn);

      await expectAsync(client.getPrCommits(7)).toBeResolvedTo([]);
    });

    it('throws when the response is not ok', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: false });
      const client = newClient(fetchFn);

      await expectAsync(client.getPrCommits(7)).toBeRejectedWithError(
        'could not fetch commits for pull request #7 in darthjee/arcanum'
      );
    });
  });
});
