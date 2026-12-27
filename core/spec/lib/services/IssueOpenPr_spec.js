import Issue from '../../../lib/services/Issue.js';
import { newGitHubClient } from '../../support/factories/githubClient.js';
import { newIssueContext, rawIssue, REPO } from '../../support/factories/issue.js';
import { captureRejection } from '../../support/utils/captureRejection.js';

describe('Issue open-PR detection', () => {
  const pull = ({ headRepo = { id: 1 }, ref = 'issue-12', ...fields } = {}) => ({
    number: 30,
    head: { ref, repo: headRepo },
    base: { repo: { id: 1 } },
    ...fields
  });

  let fetchFn;
  let issueClient;

  beforeEach(() => {
    issueClient = { getIssue: jasmine.createSpy('getIssue').and.resolveTo(rawIssue(['Refined'])) };
  });

  const phaseWith = (body) => {
    fetchFn = jasmine.createSpy('fetch').and.resolveTo({ ok: true, json: async () => body });

    return new Issue({
      id: 12,
      context: newIssueContext(),
      githubClient: newGitHubClient(fetchFn),
      issueClient
    }).phase();
  };

  it('resolves to monitor for a draft PR', async () => {
    expect(await phaseWith([pull({ draft: true })])).toEqual('monitor');
  });

  it('resolves to monitor when the matching PR is not the first one', async () => {
    expect(await phaseWith([pull({ headRepo: { id: 2 } }), pull()])).toEqual('monitor');
  });

  it('ignores a fork PR', async () => {
    expect(await phaseWith([pull({ headRepo: { id: 2 } })])).toEqual('plan');
  });

  it('ignores a PR whose head repository was deleted', async () => {
    expect(await phaseWith([pull({ headRepo: null })])).toEqual('plan');
  });

  it('asks for open PRs only, so a closed or merged PR falls back to the labels', async () => {
    expect(await phaseWith([])).toEqual('plan');
    expect(fetchFn.calls.mostRecent().args[0]).toContain('head=darthjee:issue-12&state=open');
  });

  it('rejects a non-array response without reading the labels', async () => {
    const error = await captureRejection(phaseWith({ message: 'oops' }));

    expect(error.message).toEqual(`Error: could not look up the open pull request for #12 on ${REPO}`);
    expect(issueClient.getIssue).not.toHaveBeenCalled();
  });
});
