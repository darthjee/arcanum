import { REPO, TOKEN } from '../../../../support/factories/githubClient.js';
import { newIssueClient } from '../../../../support/factories/issueClient.js';

describe('IssueClient #addLabel', () => {
  it('POSTs the label with the auth + content-type headers', async () => {
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true });
    const client = newIssueClient(fetchFn);

    await client.addLabel('10', 'Enqueued');

    expect(fetchFn).toHaveBeenCalledWith(`https://api.github.com/repos/${REPO}/issues/10/labels`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ labels: ['Enqueued'] }),
      signal: jasmine.anything()
    });
  });
});

describe('IssueClient #removeLabel', () => {
  it('DELETEs the (URL-encoded) label with the auth header', async () => {
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true });
    const client = newIssueClient(fetchFn);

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

describe('IssueClient #createIssue', () => {
  it('POSTs the title/body with the auth + content-type headers', async () => {
    const created = { number: 42 };
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true, json: async () => created });
    const client = newIssueClient(fetchFn);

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
    const client = newIssueClient(fetchFn);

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
    const client = newIssueClient(fetchFn);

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
    const client = newIssueClient(fetchFn);

    await expectAsync(client.createIssue('My title', 'My body')).toBeRejectedWithError(
      `Error: could not create issue on ${REPO}`
    );
  });
});

describe('IssueClient #updateIssue', () => {
  it('PATCHes the title/body with the auth + content-type headers', async () => {
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true });
    const client = newIssueClient(fetchFn);

    await client.updateIssue('10', { title: 'New title', body: 'New body' });

    expect(fetchFn).toHaveBeenCalledWith(`https://api.github.com/repos/${REPO}/issues/10`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'New title', body: 'New body' }),
      signal: jasmine.anything()
    });
  });
});

describe('IssueClient #updateIssue without a title', () => {
  it('omits the title from the PATCH payload', async () => {
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true });
    const client = newIssueClient(fetchFn);

    await client.updateIssue('10', { body: 'New body' });

    expect(fetchFn.calls.mostRecent().args[1].body).toEqual(JSON.stringify({ body: 'New body' }));
  });
});

describe('IssueClient #postComment', () => {
  it('POSTs the comment body with the auth + content-type headers', async () => {
    const fetchFn = jasmine.createSpy().and.resolveTo({ ok: true });
    const client = newIssueClient(fetchFn);

    await client.postComment('7', 'Great work!');

    expect(fetchFn).toHaveBeenCalledWith(`https://api.github.com/repos/${REPO}/issues/7/comments`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: 'Great work!' }),
      signal: jasmine.anything()
    });
  });
});
