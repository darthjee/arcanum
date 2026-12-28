import { loadFixture } from '../../../../support/factories/githubIssue.js';
import { REPO, TOKEN } from '../../../../support/factories/githubClient.js';
import { newIssueClient, servePages } from '../../../../support/factories/issueClient.js';

describe('IssueClient #searchOpenIssuesUpdatedSince', () => {
  const SINCE = '2026-01-01T00:00:00Z';

  function searchUrl(query) {
    return `https://api.github.com/search/issues?q=${encodeURIComponent(query)}&per_page=100`;
  }

  it('queries open issues of the repo updated since the timestamp', async () => {
    const payload = await loadFixture('github_search_issues_success.json');
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => payload });
    const client = newIssueClient(fetchFn);

    await client.searchOpenIssuesUpdatedSince(SINCE);

    expect(fetchFn).toHaveBeenCalledWith(
      searchUrl(`repo:${REPO} is:issue is:open updated:>${SINCE}`),
      jasmine.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
    );
  });

  it('restricts the query to the author when given', async () => {
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => ({ items: [] }) });
    const client = newIssueClient(fetchFn);

    await client.searchOpenIssuesUpdatedSince(SINCE, { author: 'darthjee' });

    expect(fetchFn).toHaveBeenCalledWith(
      searchUrl(`repo:${REPO} is:issue is:open author:darthjee updated:>${SINCE}`),
      jasmine.anything()
    );
  });

  it('maps the items to gh issue list\'s number/title/updatedAt/labels shape', async () => {
    const payload = await loadFixture('github_search_issues_success.json');
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => payload });
    const client = newIssueClient(fetchFn);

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
    const client = newIssueClient(fetchFn);

    await expectAsync(client.searchOpenIssuesUpdatedSince(SINCE)).toBeResolvedTo([]);
  });

  it('defaults missing labels to []', async () => {
    const fetchFn = jasmine.createSpy().and.resolveTo({
      ok: true,
      json: async () => ({ items: [{ number: 1, title: 't', updated_at: 'u' }] })
    });
    const client = newIssueClient(fetchFn);

    await expectAsync(client.searchOpenIssuesUpdatedSince(SINCE)).toBeResolvedTo([
      { number: 1, title: 't', updatedAt: 'u', labels: [] }
    ]);
  });

  it('throws a descriptive error on a failed request', async () => {
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: false });
    const client = newIssueClient(fetchFn);

    await expectAsync(client.searchOpenIssuesUpdatedSince(SINCE)).toBeRejectedWithError(
      `Error: could not search issues in ${REPO}`
    );
  });
});

describe('IssueClient #listOpenIssues', () => {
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
    const fetchFn = servePages(pages);

    const result = await newIssueClient(fetchFn).listOpenIssues();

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
    const fetchFn = servePages(pages);

    const result = await newIssueClient(fetchFn).listOpenIssues();

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(result.length).toBe(99);
    expect(result[0]).toEqual({ number: 2, title: 'T2', body: '', labels: [{ name: 'Epic' }, { name: 'bug' }] });
    expect(result[1]).toEqual({ number: 3, title: 'T3', body: 'B3', labels: [{ name: 'Epic' }] });
  });

  it('returns an empty list for a repo without open issues', async () => {
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => [] });

    await expectAsync(newIssueClient(fetchFn).listOpenIssues()).toBeResolvedTo([]);
  });

  it('throws the documented error when a page fails', async () => {
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: false });

    await expectAsync(newIssueClient(fetchFn).listOpenIssues()).toBeRejectedWithError(
      `Error: could not list open issues in ${REPO}`
    );
  });
});

describe('IssueClient #listIssueComments', () => {
  it('reads page after page until a short page, keeping the order', async () => {
    const page = (from, count) => Array.from({ length: count }, (_, index) => ({ id: from + index }));
    const fetchFn = servePages([page(1, 100), page(101, 100), page(201, 2)]);

    const result = await newIssueClient(fetchFn).listIssueComments('10');

    expect(result.map(({ id }) => id)).toEqual(page(1, 202).map(({ id }) => id));
    expect(fetchFn.calls.allArgs().map(([url]) => url)).toEqual([1, 2, 3].map((number) => (
      `https://api.github.com/repos/${REPO}/issues/10/comments?per_page=100&page=${number}`
    )));
    expect(fetchFn.calls.allArgs().every(([, options]) => options.method === undefined)).toBeTrue();
  });

  it('returns an empty list for an issue without comments', async () => {
    await expectAsync(newIssueClient(servePages([[]])).listIssueComments('10')).toBeResolvedTo([]);
  });

  it('throws the documented error when a later page fails', async () => {
    const full = Array.from({ length: 100 }, (_, index) => ({ id: index }));
    const fetchFn = jasmine.createSpy().and.returnValues(
      Promise.resolve({ ok: true, json: async () => full }),
      Promise.resolve({ ok: false })
    );

    await expectAsync(newIssueClient(fetchFn).listIssueComments('10')).toBeRejectedWithError(
      `Error: could not list comments of #10 in ${REPO}`
    );
  });

  it('throws rather than report no comments when the response is not a list', async () => {
    await expectAsync(newIssueClient(servePages([{ message: 'odd' }])).listIssueComments('10')).toBeRejectedWithError(
      `Error: could not list comments of #10 in ${REPO}`
    );
  });
});
