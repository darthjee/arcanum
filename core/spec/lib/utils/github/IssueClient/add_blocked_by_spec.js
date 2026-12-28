import { REPO, TOKEN } from '../../../../support/factories/githubClient.js';
import { newIssueClient } from '../../../../support/factories/issueClient.js';

describe('IssueClient #addBlockedBy', () => {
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

    await newIssueClient(fetchFn).addBlockedBy('10', '3');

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

    await expectAsync(newIssueClient(fetchFn).addBlockedBy('10', '3')).toBeResolved();
    expect(fetchFn.calls.count()).toEqual(3);
  });

  it('throws when a 422 is not an existing dependency', async () => {
    const fetchFn = fakeFetch({ postStatus: 422, blockers: [{ number: 99 }] });

    await expectAsync(newIssueClient(fetchFn).addBlockedBy('10', '3')).toBeRejectedWithError(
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

    await expectAsync(newIssueClient(fetchFn).addBlockedBy('10', '3')).toBeRejectedWithError(
      `could not add blocker #3 to issue #10 on ${REPO}`
    );
  });

  it('throws, without POSTing, when the blocker lookup fails', async () => {
    const fetchFn = fakeFetch({ lookupFails: true });

    await expectAsync(newIssueClient(fetchFn).addBlockedBy('10', '3')).toBeRejectedWithError(
      `could not add blocker #3 to issue #10 on ${REPO}`
    );
    expect(fetchFn.calls.count()).toEqual(1);
  });

  it('throws when the blocker has no numeric database id', async () => {
    const fetchFn = jasmine.createSpy('fetch').and.resolveTo({ ok: true, json: async () => ({ number: 3 }) });

    await expectAsync(newIssueClient(fetchFn).addBlockedBy('10', '3')).toBeRejectedWithError(
      `could not add blocker #3 to issue #10 on ${REPO}`
    );
    expect(fetchFn.calls.count()).toEqual(1);
  });

  it('throws when fetch itself rejects', async () => {
    const client = newIssueClient(jasmine.createSpy('fetch').and.rejectWith(new Error('timeout')));

    await expectAsync(client.addBlockedBy('10', '3')).toBeRejectedWithError(
      `could not add blocker #3 to issue #10 on ${REPO}`
    );
  });
});
