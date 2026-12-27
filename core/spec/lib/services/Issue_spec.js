import Issue from '../../../lib/services/Issue.js';
import { newIssueContext, rawIssue, REPO } from '../../support/factories/issue.js';
import { captureRejection } from '../../support/utils/captureRejection.js';

describe('Issue', () => {
  let context;
  let githubClient;
  let issueClient;

  beforeEach(() => {
    context = newIssueContext();
    githubClient = { findOpenPr: jasmine.createSpy('findOpenPr').and.resolveTo(null) };
    issueClient = { getIssue: jasmine.createSpy('getIssue').and.resolveTo(rawIssue()) };
  });

  const phase = (id = 12) => new Issue({ id, context, githubClient, issueClient }).phase();

  const phaseOf = (labelNames) => {
    issueClient.getIssue.and.resolveTo(rawIssue(labelNames));

    return phase();
  };

  const messageOf = async (promise) => (await captureRejection(promise))?.message;

  describe('#phase', () => {
    const table = [
      [[], 'enhance'],
      [['Idea'], 'enhance'],
      [['Writting'], 'enhance'],
      [['Enhancing'], 'enhance'],
      [['Created'], 'discuss'],
      [['Refined'], 'plan'],
      [['Ready'], 'implement']
    ];

    table.forEach(([labelNames, expected]) => {
      it(`resolves to ${expected} for labels [${labelNames}]`, async () => {
        expect(await phaseOf(labelNames)).toEqual(expected);
      });
    });

    const combinations = [
      [['Created', 'Ready'], 'implement'],
      [['Ready', 'Refined', 'Created'], 'implement'],
      [['Created', 'Refined'], 'plan'],
      [['Created', 'Enhancing'], 'discuss'],
      [['Refined', 'Needs Input'], 'plan']
    ];

    combinations.forEach(([labelNames, expected]) => {
      it(`takes the furthest stage, ${expected}, for labels [${labelNames}]`, async () => {
        expect(await phaseOf(labelNames)).toEqual(expected);
      });
    });

    [
      'Ready for Work', 'Enqueued', 'Needs Input', 'Fetched', 'Working', 'Planning',
      'Split', 'Epic', 'Spawned', 'Question', 'shipit', 'auto-shipit', 'Automated', 'PR'
    ].forEach((label) => {
      it(`ignores the ${label} label`, async () => {
        expect(await phaseOf([label])).toEqual('enhance');
      });
    });

    [['ready', 'implement'], ['REFINED', 'plan'], ['cReAtEd', 'discuss']].forEach(([label, expected]) => {
      it(`matches the ${label} label ignoring case`, async () => {
        expect(await phaseOf([label])).toEqual(expected);
      });
    });

    it('skips label entries without a string name', async () => {
      const labels = [null, {}, { name: 7 }, 'Ready', { name: 'Refined' }];

      issueClient.getIssue.and.resolveTo(rawIssue([], { labels }));

      expect(await phase()).toEqual('plan');
    });

    ['Created', 'Refined', 'Ready'].forEach((label) => {
      it(`resolves to monitor over ${label} when there is an open PR, without fetching the issue`, async () => {
        githubClient.findOpenPr.and.resolveTo({ number: 30 });
        issueClient.getIssue.and.resolveTo(rawIssue([label]));

        expect(await phase()).toEqual('monitor');
        expect(issueClient.getIssue).not.toHaveBeenCalled();
      });
    });

    [12, '12'].forEach((id) => {
      it(`accepts the ${typeof id} id ${id}`, async () => {
        expect(await phase(id)).toEqual('enhance');
        expect(githubClient.findOpenPr).toHaveBeenCalledOnceWith('issue-12');
        expect(issueClient.getIssue).toHaveBeenCalledOnceWith(id);
      });
    });

    [0, -1, 1.5, '0', '007', '#12', '1.5', ' 12', '', undefined, null, ['12']].forEach((id) => {
      it(`rejects the id ${JSON.stringify(id)} before any call`, async () => {
        const issue = new Issue({ id, context, githubClient, issueClient });

        expect(await messageOf(issue.phase())).toEqual(`Error: invalid issue id '${String(id)}'`);
        expect(context.resolveWithRef).not.toHaveBeenCalled();
        expect(context.getToken).not.toHaveBeenCalled();
        expect(githubClient.findOpenPr).not.toHaveBeenCalled();
        expect(issueClient.getIssue).not.toHaveBeenCalled();
      });
    });

    it('does not throw on construction with an invalid id', () => {
      expect(() => new Issue({ id: '#12', context })).not.toThrow();
    });

    ['resolveWithRef', 'getToken'].forEach((method) => {
      it(`propagates a ${method} failure unchanged, with no request`, async () => {
        const error = new Error(`Error: ${method} failed`);

        context[method].and.rejectWith(error);

        expect(await captureRejection(phase())).toBe(error);
        expect(githubClient.findOpenPr).not.toHaveBeenCalled();
        expect(issueClient.getIssue).not.toHaveBeenCalled();
      });
    });

    it('rejects when the PR lookup fails, without falling back to the labels', async () => {
      githubClient.findOpenPr.and.rejectWith(new Error('boom'));

      expect(await messageOf(phase())).toEqual(`Error: could not look up the open pull request for #12 on ${REPO}`);
      expect(issueClient.getIssue).not.toHaveBeenCalled();
    });

    it('propagates a getIssue failure unchanged', async () => {
      const error = new Error(`Error: could not fetch issue #12 from ${REPO}`);

      issueClient.getIssue.and.rejectWith(error);

      expect(await captureRejection(phase())).toBe(error);
    });

    const unreadable = [
      ['a null body', null],
      ['a string body', 'Ready'],
      ['an array body', []],
      ['a missing labels array', rawIssue([], { labels: undefined })],
      ['a non-array labels field', rawIssue([], { labels: {} })]
    ];

    unreadable.forEach(([description, body]) => {
      it(`rejects ${description}`, async () => {
        issueClient.getIssue.and.resolveTo(body);

        expect(await messageOf(phase())).toEqual(`Error: could not fetch issue #12 from ${REPO}`);
      });
    });

    const elsewhere = [
      ['another number', { number: 13 }],
      ['another repository', { repository_url: 'https://api.github.com/repos/darthjee/other' }],
      ['an owner suffix match', { repository_url: `https://api.github.com/repos/x${REPO}` }],
      ['no repository_url', { repository_url: undefined }]
    ];

    elsewhere.forEach(([description, overrides]) => {
      it(`rejects a transferred issue with ${description}`, async () => {
        issueClient.getIssue.and.resolveTo(rawIssue(['Ready'], overrides));

        expect(await messageOf(phase())).toEqual(`Error: issue #12 is not in ${REPO}`);
      });
    });

    it('matches the repository ignoring case', async () => {
      const repositoryUrl = 'https://api.github.com/repos/DarthJee/Arcanum';

      issueClient.getIssue.and.resolveTo(rawIssue(['Ready'], { repository_url: repositoryUrl }));

      expect(await phase()).toEqual('implement');
    });

    it('rejects a pull request number', async () => {
      issueClient.getIssue.and.resolveTo(rawIssue(['Ready'], { pull_request: {} }));

      expect(await messageOf(phase())).toEqual('Error: #12 is a pull request, not an issue');
    });
  });
});
