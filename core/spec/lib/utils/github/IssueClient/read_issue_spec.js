import { REPO, TOKEN } from '../../../../support/factories/githubClient.js';
import { newIssueClient } from '../../../../support/factories/issueClient.js';

describe('IssueClient #getIssue', () => {
  it('requests the issue with the auth header', async () => {
    const issue = { number: 10, labels: [{ name: 'Ready for Work' }] };
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => issue });
    const client = newIssueClient(fetchFn);

    const result = await client.getIssue('10');

    expect(fetchFn).toHaveBeenCalledWith(
      `https://api.github.com/repos/${REPO}/issues/10`,
      jasmine.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
    );
    expect(result).toEqual(issue);
  });

  it('throws a descriptive error when the response is not ok', async () => {
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: false });
    const client = newIssueClient(fetchFn);

    await expectAsync(client.getIssue('10')).toBeRejectedWithError(
      `Error: could not fetch issue #10 from ${REPO}`
    );
  });

  it('throws a descriptive error when fetch itself rejects (e.g. timeout)', async () => {
    const fetchFn = jasmine.createSpy().and.rejectWith(new Error('timeout'));
    const client = newIssueClient(fetchFn);

    await expectAsync(client.getIssue('10')).toBeRejectedWithError(
      `Error: could not fetch issue #10 from ${REPO}`
    );
  });

  it('throws a descriptive error on a malformed (non-JSON) response', async () => {
    const fetchFn = jasmine.createSpy().and.resolveTo({
      ok: true,
      json: async () => { throw new SyntaxError('bad json'); }
    });
    const client = newIssueClient(fetchFn);

    await expectAsync(client.getIssue('10')).toBeRejectedWithError(
      `Error: could not fetch issue #10 from ${REPO}`
    );
  });
});

describe('IssueClient #getParent', () => {
  it('GETs the parent and returns it', async () => {
    const parent = { number: 7, title: 'Epic' };
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, status: 200, json: async () => parent });
    const client = newIssueClient(fetchFn);

    const result = await client.getParent('10');

    expect(fetchFn).toHaveBeenCalledOnceWith(
      `https://api.github.com/repos/${REPO}/issues/10/parent`,
      jasmine.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
    );
    expect(result).toEqual(parent);
  });

  it('returns null on a 404 (no parent)', async () => {
    const client = newIssueClient(jasmine.createSpy().and.resolveTo({ ok: false, status: 404 }));

    expect(await client.getParent('10')).toBeNull();
  });

  it('throws on a 500', async () => {
    const client = newIssueClient(jasmine.createSpy().and.resolveTo({ ok: false, status: 500 }));

    await expectAsync(client.getParent('10')).toBeRejectedWithError(
      `Error: could not fetch parent of #10 from ${REPO}`
    );
  });

  it('throws when fetch itself rejects', async () => {
    const client = newIssueClient(jasmine.createSpy().and.rejectWith(new Error('timeout')));

    await expectAsync(client.getParent('10')).toBeRejectedWithError(
      `Error: could not fetch parent of #10 from ${REPO}`
    );
  });
});

describe('IssueClient #getBlockedBy', () => {
  it('GETs the blocked_by dependencies with the auth header, and never writes', async () => {
    const blockers = [{ number: 3, state: 'open', state_reason: null }];
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => blockers });
    const client = newIssueClient(fetchFn);

    const result = await client.getBlockedBy('10');

    expect(fetchFn).toHaveBeenCalledOnceWith(
      `https://api.github.com/repos/${REPO}/issues/10/dependencies/blocked_by?per_page=100`,
      jasmine.objectContaining({ headers: { Authorization: `Bearer ${TOKEN}` } })
    );
    expect(fetchFn.calls.argsFor(0)[1].method).toBeUndefined();
    expect(result).toEqual(blockers);
  });

  it('throws a descriptive error when the response is not ok', async () => {
    const client = newIssueClient(jasmine.createSpy().and.resolveTo({ ok: false }));

    await expectAsync(client.getBlockedBy('10')).toBeRejectedWithError(
      `Error: could not fetch blockers of #10 from ${REPO}`
    );
  });

  it('throws a descriptive error when fetch itself rejects', async () => {
    const client = newIssueClient(jasmine.createSpy().and.rejectWith(new Error('timeout')));

    await expectAsync(client.getBlockedBy('10')).toBeRejectedWithError(
      `Error: could not fetch blockers of #10 from ${REPO}`
    );
  });
});
