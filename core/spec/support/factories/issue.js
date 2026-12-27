export const REPO = 'darthjee/arcanum';

/**
 * Build a raw GitHub issue object of `REPO`, as `IssueClient#getIssue`
 * resolves it.
 * @param {string[]} [labelNames] - the issue's label names.
 * @param {object} [overrides] - fields replacing the defaults.
 * @returns {object} the raw issue.
 */
export function rawIssue(labelNames = [], overrides = {}) {
  return {
    number: 12,
    repository_url: `https://api.github.com/repos/${REPO}`,
    labels: labelNames.map((name) => ({ name })),
    ...overrides
  };
}

/**
 * Build a spy-backed context exposing what `Issue` reads from a
 * `RepoContext`.
 * @returns {{resolveWithRef: jasmine.Spy, getToken: jasmine.Spy}} the
 *   fake context.
 */
export function newIssueContext() {
  return {
    resolveWithRef: jasmine.createSpy('resolveWithRef').and.resolveTo({ repo: REPO }),
    getToken: jasmine.createSpy('getToken').and.resolveTo('fake-token')
  };
}
