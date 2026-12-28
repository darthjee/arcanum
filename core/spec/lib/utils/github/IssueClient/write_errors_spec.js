import { REPO } from '../../../../support/factories/githubClient.js';
import { newIssueClient } from '../../../../support/factories/issueClient.js';

describe('IssueClient write operation error handling', () => {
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
      const client = newIssueClient(fetchFn);

      await expectAsync(call(client)).toBeRejectedWithError(error);
    });
  }

  for (const { operation, call, error } of cases) {
    it(`${operation} throws a descriptive error when fetch itself rejects`, async () => {
      const fetchFn = jasmine.createSpy().and.rejectWith(new Error('network error'));
      const client = newIssueClient(fetchFn);

      await expectAsync(call(client)).toBeRejectedWithError(error);
    });
  }
});
