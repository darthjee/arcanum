import IssueClient from '../../../lib/utils/github/IssueClient.js';
import { newGitHubContext } from './githubClient.js';

/**
 * Build an `IssueClient` over the spy-backed context of `newGitHubContext`.
 * @param {(url: string, options?: object) => Promise<object>} fetchFn - the
 *   (fake) `fetch` the client issues its requests through.
 * @returns {IssueClient} the client under test.
 */
export function newIssueClient(fetchFn) {
  return new IssueClient({ context: newGitHubContext(), fetchFn, timeoutMs: 5 });
}

/**
 * Build a `fetch` spy serving a paged endpoint by its `page` query parameter.
 * @param {Array<unknown>} pages - the JSON body of each page.
 * @returns {jasmine.Spy} the `fetch` fake.
 */
export function servePages(pages) {
  return jasmine.createSpy().and.callFake(async (url) => ({
    ok: true,
    json: async () => pages[Number(new URL(url).searchParams.get('page')) - 1]
  }));
}
