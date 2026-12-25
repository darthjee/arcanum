import IssueClient from '../../../../lib/utils/github/IssueClient.js';
import { loadFixture } from '../../../support/factories/githubIssue.js';
import { createRepoContextMock } from '../../../support/factories/repoContextFactory.js';

const REPO = 'darthjee/arcanum';
const TOKEN = 'fake-token';

describe('IssueClient', () => {
  function newClient(fetchFn) {
    const context = createRepoContextMock({
      origin: { resolveWithRef: jasmine.createSpy().and.resolveTo({ domain: 'github.com', repo: REPO, repoRef: REPO }) },
      githubToken: { get: jasmine.createSpy().and.resolveTo(TOKEN) }
    });

    return new IssueClient({ context, fetchFn, timeoutMs: 5 });
  }

  describe('#getIssue', () => {
    it('requests the issue with the auth header', async () => {
      const issue = { number: 10, labels: [{ name: 'Ready for Work' }] };
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => issue });
      const client = newClient(fetchFn);

      const result = await client.getIssue('10');

      expect(fetchFn).toHaveBeenCalledWith(
        `https://api.github.com/repos/${REPO}/issues/10`,
        jasmine.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
      );
      expect(result).toEqual(issue);
    });

    it('throws a descriptive error when the response is not ok', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: false });
      const client = newClient(fetchFn);

      await expectAsync(client.getIssue('10')).toBeRejectedWithError(
        `Error: could not fetch issue #10 from ${REPO}`
      );
    });

    it('throws a descriptive error when fetch itself rejects (e.g. timeout)', async () => {
      const fetchFn = jasmine.createSpy().and.rejectWith(new Error('timeout'));
      const client = newClient(fetchFn);

      await expectAsync(client.getIssue('10')).toBeRejectedWithError(
        `Error: could not fetch issue #10 from ${REPO}`
      );
    });

    it('throws a descriptive error on a malformed (non-JSON) response', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({
        ok: true,
        json: async () => { throw new SyntaxError('bad json'); }
      });
      const client = newClient(fetchFn);

      await expectAsync(client.getIssue('10')).toBeRejectedWithError(
        `Error: could not fetch issue #10 from ${REPO}`
      );
    });
  });

  describe('#getParent', () => {
    it('GETs the parent and returns it', async () => {
      const parent = { number: 7, title: 'Epic' };
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, status: 200, json: async () => parent });
      const client = newClient(fetchFn);

      const result = await client.getParent('10');

      expect(fetchFn).toHaveBeenCalledOnceWith(
        `https://api.github.com/repos/${REPO}/issues/10/parent`,
        jasmine.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
      );
      expect(result).toEqual(parent);
    });

    it('returns null on a 404 (no parent)', async () => {
      const client = newClient(jasmine.createSpy().and.resolveTo({ ok: false, status: 404 }));

      expect(await client.getParent('10')).toBeNull();
    });

    it('throws on a 500', async () => {
      const client = newClient(jasmine.createSpy().and.resolveTo({ ok: false, status: 500 }));

      await expectAsync(client.getParent('10')).toBeRejectedWithError(
        `Error: could not fetch parent of #10 from ${REPO}`
      );
    });

    it('throws when fetch itself rejects', async () => {
      const client = newClient(jasmine.createSpy().and.rejectWith(new Error('timeout')));

      await expectAsync(client.getParent('10')).toBeRejectedWithError(
        `Error: could not fetch parent of #10 from ${REPO}`
      );
    });
  });

  describe('#getBlockedBy', () => {
    it('GETs the blocked_by dependencies with the auth header, and never writes', async () => {
      const blockers = [{ number: 3, state: 'open', state_reason: null }];
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => blockers });
      const client = newClient(fetchFn);

      const result = await client.getBlockedBy('10');

      expect(fetchFn).toHaveBeenCalledOnceWith(
        `https://api.github.com/repos/${REPO}/issues/10/dependencies/blocked_by?per_page=100`,
        jasmine.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
      );
      expect(fetchFn.calls.argsFor(0)[1].method).toBeUndefined();
      expect(result).toEqual(blockers);
    });

    it('throws a descriptive error when the response is not ok', async () => {
      const client = newClient(jasmine.createSpy().and.resolveTo({ ok: false }));

      await expectAsync(client.getBlockedBy('10')).toBeRejectedWithError(
        `Error: could not fetch blockers of #10 from ${REPO}`
      );
    });

    it('throws a descriptive error when fetch itself rejects', async () => {
      const client = newClient(jasmine.createSpy().and.rejectWith(new Error('timeout')));

      await expectAsync(client.getBlockedBy('10')).toBeRejectedWithError(
        `Error: could not fetch blockers of #10 from ${REPO}`
      );
    });
  });

  describe('#addBlockedBy', () => {
    const BLOCKER_DB_ID = 5003;

    /**
     * @param {object} [opts] - behavior overrides.
     * @param {boolean} [opts.postStatus] - the status of the POST (default 201).
     * @param {object[]} [opts.blockers] - what the re-read of the blockers returns.
     * @param {boolean} [opts.lookupFails] - whether the blocker lookup fails.
     * @returns {jasmine.Spy} a fetch spy answering the three calls.
     */
    function fakeFetch({ postStatus = 201, blockers = [], lookupFails = false } = {}) {
      return jasmine.createSpy('fetch').and.callFake(async (url, options = {}) => {
        if (options.method === 'POST') {
          return { ok: postStatus < 300, status: postStatus, json: async () => ({}) };
        }

        if (url.includes('/dependencies/blocked_by')) {
          return { ok: true, json: async () => blockers };
        }

        return lookupFails
          ? { ok: false, status: 404 }
          : { ok: true, json: async () => ({ id: BLOCKER_DB_ID, number: 3 }) };
      });
    }

    it('looks up the blocker\'s database id, then POSTs it as issue_id', async () => {
      const fetchFn = fakeFetch();

      await newClient(fetchFn).addBlockedBy('10', '3');

      expect(fetchFn.calls.count()).toEqual(2);
      expect(fetchFn.calls.argsFor(0)[0]).toEqual(`https://api.github.com/repos/${REPO}/issues/3`);
      expect(fetchFn.calls.argsFor(0)[1].method).toBeUndefined();
      expect(fetchFn.calls.argsFor(1)[0])
        .toEqual(`https://api.github.com/repos/${REPO}/issues/10/dependencies/blocked_by`);
      expect(fetchFn.calls.argsFor(1)[1].method).toEqual('POST');
      expect(JSON.parse(fetchFn.calls.argsFor(1)[1].body)).toEqual({ issue_id: BLOCKER_DB_ID });
      expect(fetchFn.calls.argsFor(1)[1].headers).toEqual(jasmine.objectContaining({
        Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json'
      }));
    });

    it('counts a 422 as success when the blockers already list the blocker', async () => {
      const fetchFn = fakeFetch({ postStatus: 422, blockers: [{ number: 3 }] });

      await expectAsync(newClient(fetchFn).addBlockedBy('10', '3')).toBeResolved();
      expect(fetchFn.calls.count()).toEqual(3);
    });

    it('throws when a 422 is not an existing dependency', async () => {
      const fetchFn = fakeFetch({ postStatus: 422, blockers: [{ number: 99 }] });

      await expectAsync(newClient(fetchFn).addBlockedBy('10', '3')).toBeRejectedWithError(
        `could not add blocker #3 to issue #10 on ${REPO}`
      );
    });

    it('throws on a server error when the blockers cannot be re-read either', async () => {
      const fetchFn = jasmine.createSpy('fetch').and.callFake(async (url, options = {}) => {
        if (options.method === 'POST' || url.includes('/dependencies/')) {
          return { ok: false, status: 500 };
        }

        return { ok: true, json: async () => ({ id: BLOCKER_DB_ID }) };
      });

      await expectAsync(newClient(fetchFn).addBlockedBy('10', '3')).toBeRejectedWithError(
        `could not add blocker #3 to issue #10 on ${REPO}`
      );
    });

    it('throws, without POSTing, when the blocker lookup fails', async () => {
      const fetchFn = fakeFetch({ lookupFails: true });

      await expectAsync(newClient(fetchFn).addBlockedBy('10', '3')).toBeRejectedWithError(
        `could not add blocker #3 to issue #10 on ${REPO}`
      );
      expect(fetchFn.calls.count()).toEqual(1);
    });

    it('throws when the blocker has no numeric database id', async () => {
      const fetchFn = jasmine.createSpy('fetch').and.resolveTo({ ok: true, json: async () => ({ number: 3 }) });

      await expectAsync(newClient(fetchFn).addBlockedBy('10', '3')).toBeRejectedWithError(
        `could not add blocker #3 to issue #10 on ${REPO}`
      );
      expect(fetchFn.calls.count()).toEqual(1);
    });

    it('throws when fetch itself rejects', async () => {
      const client = newClient(jasmine.createSpy('fetch').and.rejectWith(new Error('timeout')));

      await expectAsync(client.addBlockedBy('10', '3')).toBeRejectedWithError(
        `could not add blocker #3 to issue #10 on ${REPO}`
      );
    });
  });

  describe('#searchOpenIssuesUpdatedSince', () => {
    const SINCE = '2026-01-01T00:00:00Z';

    function searchUrl(query) {
      return `https://api.github.com/search/issues?q=${encodeURIComponent(query)}&per_page=100`;
    }

    it('queries open issues of the repo updated since the timestamp', async () => {
      const payload = await loadFixture('github_search_issues_success.json');
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => payload });
      const client = newClient(fetchFn);

      await client.searchOpenIssuesUpdatedSince(SINCE);

      expect(fetchFn).toHaveBeenCalledWith(
        searchUrl(`repo:${REPO} is:issue is:open updated:>${SINCE}`),
        jasmine.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
      );
    });

    it('restricts the query to the author when given', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => ({ items: [] }) });
      const client = newClient(fetchFn);

      await client.searchOpenIssuesUpdatedSince(SINCE, { author: 'darthjee' });

      expect(fetchFn).toHaveBeenCalledWith(
        searchUrl(`repo:${REPO} is:issue is:open author:darthjee updated:>${SINCE}`),
        jasmine.anything()
      );
    });

    it('maps the items to gh issue list\'s number/title/updatedAt/labels shape', async () => {
      const payload = await loadFixture('github_search_issues_success.json');
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => payload });
      const client = newClient(fetchFn);

      await expectAsync(client.searchOpenIssuesUpdatedSince(SINCE)).toBeResolvedTo([
        {
          number: 12,
          title: 'First issue',
          updatedAt: '2026-01-02T03:04:05Z',
          labels: [{ name: 'Created' }, { name: 'Bug' }]
        },
        { number: 13, title: 'Second issue', updatedAt: '2026-01-02T03:05:00Z', labels: [] }
      ]);
    });

    it('returns [] when the body has no items array', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => ({}) });
      const client = newClient(fetchFn);

      await expectAsync(client.searchOpenIssuesUpdatedSince(SINCE)).toBeResolvedTo([]);
    });

    it('defaults missing labels to []', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({
        ok: true,
        json: async () => ({ items: [{ number: 1, title: 't', updated_at: 'u' }] })
      });
      const client = newClient(fetchFn);

      await expectAsync(client.searchOpenIssuesUpdatedSince(SINCE)).toBeResolvedTo([
        { number: 1, title: 't', updatedAt: 'u', labels: [] }
      ]);
    });

    it('throws a descriptive error on a failed request', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: false });
      const client = newClient(fetchFn);

      await expectAsync(client.searchOpenIssuesUpdatedSince(SINCE)).toBeRejectedWithError(
        `Error: could not search issues in ${REPO}`
      );
    });
  });

  describe('#listOpenIssues', () => {
    /**
     * @param {number} from - the first issue number.
     * @param {number} count - how many issues.
     * @returns {object[]} issues as the REST API returns them.
     */
    const issues = (from, count) => Array.from({ length: count }, (_, index) => ({
      number: from + index, title: `T${from + index}`, body: `B${from + index}`, labels: [{ name: 'Epic', id: 1 }]
    }));

    it('reads page after page until a short page', async () => {
      const pages = [issues(1, 100), issues(101, 100), issues(201, 3)];
      const fetchFn = jasmine.createSpy().and.callFake(async (url) => ({
        ok: true,
        json: async () => pages[Number(new URL(url).searchParams.get('page')) - 1]
      }));

      const result = await newClient(fetchFn).listOpenIssues();

      expect(result.length).toBe(203);
      expect(fetchFn.calls.allArgs().map(([url]) => url)).toEqual([1, 2, 3].map((page) => (
        `https://api.github.com/repos/${REPO}/issues?state=open&per_page=100&page=${page}`
      )));
      expect(fetchFn.calls.allArgs().every(([, options]) => options.method === undefined)).toBeTrue();
    });

    it('drops pull requests, keeps paging on their count and maps the fields', async () => {
      const first = issues(1, 100);

      first[0] = { ...first[0], pull_request: { url: 'x' } };
      first[1] = { number: 2, title: 'T2', body: null, labels: [{ name: 'Epic', id: 1 }, { name: 'bug' }] };
      const pages = [first, []];
      const fetchFn = jasmine.createSpy().and.callFake(async (url) => ({
        ok: true,
        json: async () => pages[Number(new URL(url).searchParams.get('page')) - 1]
      }));

      const result = await newClient(fetchFn).listOpenIssues();

      expect(fetchFn).toHaveBeenCalledTimes(2);
      expect(result.length).toBe(99);
      expect(result[0]).toEqual({ number: 2, title: 'T2', body: '', labels: [{ name: 'Epic' }, { name: 'bug' }] });
      expect(result[1]).toEqual({ number: 3, title: 'T3', body: 'B3', labels: [{ name: 'Epic' }] });
    });

    it('returns an empty list for a repo without open issues', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => [] });

      await expectAsync(newClient(fetchFn).listOpenIssues()).toBeResolvedTo([]);
    });

    it('throws the documented error when a page fails', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: false });

      await expectAsync(newClient(fetchFn).listOpenIssues()).toBeRejectedWithError(
        `Error: could not list open issues in ${REPO}`
      );
    });
  });

  describe('#listIssueComments', () => {
    /**
     * @param {Array<unknown>} pages - the JSON body of each page.
     * @returns {jasmine.Spy} a `fetch` serving them by `page`.
     */
    const serve = (pages) => jasmine.createSpy().and.callFake(async (url) => ({
      ok: true,
      json: async () => pages[Number(new URL(url).searchParams.get('page')) - 1]
    }));

    it('reads page after page until a short page, keeping the order', async () => {
      const page = (from, count) => Array.from({ length: count }, (_, index) => ({ id: from + index }));
      const fetchFn = serve([page(1, 100), page(101, 100), page(201, 2)]);

      const result = await newClient(fetchFn).listIssueComments('10');

      expect(result.map(({ id }) => id)).toEqual(page(1, 202).map(({ id }) => id));
      expect(fetchFn.calls.allArgs().map(([url]) => url)).toEqual([1, 2, 3].map((number) => (
        `https://api.github.com/repos/${REPO}/issues/10/comments?per_page=100&page=${number}`
      )));
      expect(fetchFn.calls.allArgs().every(([, options]) => options.method === undefined)).toBeTrue();
    });

    it('returns an empty list for an issue without comments', async () => {
      await expectAsync(newClient(serve([[]])).listIssueComments('10')).toBeResolvedTo([]);
    });

    it('throws the documented error when a later page fails', async () => {
      const full = Array.from({ length: 100 }, (_, index) => ({ id: index }));
      const fetchFn = jasmine.createSpy().and.returnValues(
        Promise.resolve({ ok: true, json: async () => full }),
        Promise.resolve({ ok: false })
      );

      await expectAsync(newClient(fetchFn).listIssueComments('10')).toBeRejectedWithError(
        `Error: could not list comments of #10 in ${REPO}`
      );
    });

    it('throws rather than report no comments when the response is not a list', async () => {
      await expectAsync(newClient(serve([{ message: 'odd' }])).listIssueComments('10')).toBeRejectedWithError(
        `Error: could not list comments of #10 in ${REPO}`
      );
    });
  });

  describe('#addLabel', () => {
    it('POSTs the label with the auth + content-type headers', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true });
      const client = newClient(fetchFn);

      await client.addLabel('10', 'Enqueued');

      expect(fetchFn).toHaveBeenCalledWith(`https://api.github.com/repos/${REPO}/issues/10/labels`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ labels: ['Enqueued'] }),
        signal: jasmine.anything()
      });
    });
  });

  describe('#removeLabel', () => {
    it('DELETEs the (URL-encoded) label with the auth header', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true });
      const client = newClient(fetchFn);

      await client.removeLabel('10', 'Ready for Work');

      expect(fetchFn).toHaveBeenCalledWith(
        `https://api.github.com/repos/${REPO}/issues/10/labels/Ready%20for%20Work`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${TOKEN}` },
          signal: jasmine.anything()
        }
      );
    });
  });

  describe('#createIssue', () => {
    it('POSTs the title/body with the auth + content-type headers', async () => {
      const created = { number: 42 };
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => created });
      const client = newClient(fetchFn);

      const result = await client.createIssue('My title', 'My body');

      expect(fetchFn).toHaveBeenCalledWith(`https://api.github.com/repos/${REPO}/issues`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'My title', body: 'My body' }),
        signal: jasmine.anything()
      });
      expect(result).toEqual(created);
    });

    it('includes the labels in the same POST body when given', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => ({ number: 42 }) });
      const client = newClient(fetchFn);

      await client.createIssue('My title', 'My body', ['Epic', 'Writting']);

      expect(fetchFn).toHaveBeenCalledOnceWith(
        `https://api.github.com/repos/${REPO}/issues`,
        jasmine.objectContaining({
          body: JSON.stringify({ title: 'My title', body: 'My body', labels: ['Epic', 'Writting'] })
        })
      );
    });

    it('omits the labels key when the labels list is empty', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => ({ number: 42 }) });
      const client = newClient(fetchFn);

      await client.createIssue('My title', 'My body', []);

      expect(fetchFn).toHaveBeenCalledWith(
        `https://api.github.com/repos/${REPO}/issues`,
        jasmine.objectContaining({ body: JSON.stringify({ title: 'My title', body: 'My body' }) })
      );
    });

    it('throws a descriptive error on a malformed (non-JSON) response', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({
        ok: true,
        json: async () => { throw new SyntaxError('bad json'); }
      });
      const client = newClient(fetchFn);

      await expectAsync(client.createIssue('My title', 'My body')).toBeRejectedWithError(
        `Error: could not create issue on ${REPO}`
      );
    });
  });

  describe('#updateIssue', () => {
    it('PATCHes the title/body with the auth + content-type headers', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true });
      const client = newClient(fetchFn);

      await client.updateIssue('10', { title: 'New title', body: 'New body' });

      expect(fetchFn).toHaveBeenCalledWith(`https://api.github.com/repos/${REPO}/issues/10`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'New title', body: 'New body' }),
        signal: jasmine.anything()
      });
    });
  });

  describe('#updateIssue without a title', () => {
    it('omits the title from the PATCH payload', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true });
      const client = newClient(fetchFn);

      await client.updateIssue('10', { body: 'New body' });

      expect(fetchFn.calls.mostRecent().args[1].body).toEqual(JSON.stringify({ body: 'New body' }));
    });
  });

  describe('#postComment', () => {
    it('POSTs the comment body with the auth + content-type headers', async () => {
      const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true });
      const client = newClient(fetchFn);

      await client.postComment('7', 'Great work!');

      expect(fetchFn).toHaveBeenCalledWith(`https://api.github.com/repos/${REPO}/issues/7/comments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: 'Great work!' }),
        signal: jasmine.anything()
      });
    });
  });

  describe('write operation error handling', () => {
    // One entry per write operation (`#addLabel`, `#removeLabel`, `#createIssue`,
    // `#updateIssue`, `#postComment`), each carrying the call to make and the exact error
    // message it must raise. Shared by both scenario loops below, mirroring
    // the case-table pattern used in `GithubToken_spec.js` (issue #541).
    const cases = [
      {
        operation: '#addLabel',
        call: (client) => client.addLabel('10', 'Enqueued'),
        error: `could not add label 'Enqueued' to issue #10 on ${REPO}`
      },
      {
        operation: '#removeLabel',
        call: (client) => client.removeLabel('10', 'Ready for Work'),
        error: `could not remove label 'Ready for Work' from issue #10 on ${REPO}`
      },
      {
        operation: '#createIssue',
        call: (client) => client.createIssue('My title', 'My body'),
        error: `Error: could not create issue on ${REPO}`
      },
      {
        operation: '#updateIssue',
        call: (client) => client.updateIssue('10', { title: 'New title', body: 'New body' }),
        error: `Error: could not update issue #10 on ${REPO}`
      },
      {
        operation: '#postComment',
        call: (client) => client.postComment('7', 'Great work!'),
        error: `Error: could not post comment on pull request #7 in ${REPO}`
      }
    ];

    for (const { operation, call, error } of cases) {
      it(`${operation} throws a descriptive error when the response is not ok`, async () => {
        const fetchFn = jasmine.createSpy().and.resolveTo({ ok: false });
        const client = newClient(fetchFn);

        await expectAsync(call(client)).toBeRejectedWithError(error);
      });
    }

    for (const { operation, call, error } of cases) {
      it(`${operation} throws a descriptive error when fetch itself rejects`, async () => {
        const fetchFn = jasmine.createSpy().and.rejectWith(new Error('network error'));
        const client = newClient(fetchFn);

        await expectAsync(call(client)).toBeRejectedWithError(error);
      });
    }
  });
});
