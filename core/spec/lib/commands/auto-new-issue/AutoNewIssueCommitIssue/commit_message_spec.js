import { COMMIT_ISSUE } from '../../../../support/factories/commitCommandSetup.js';
import { itBuildsCommitMessage } from '../../../../support/sharedExamples/commitMessageSharedExamples.js';

// `AutoNewIssueCommitIssue` — see `support/factories/commitCommandSetup.js`.

itBuildsCommitMessage(COMMIT_ISSUE, {
  titles: {
    subjectOnly: 'builds the subject-only message with the fixed architect trailer',
    newTemplate: 'resolves the architect agent email via config when the "new" template ' +
      '(.github/commit_message_template-2.0.md) is present',
    placeholder: 'substitutes a "{agent}" placeholder in the resolved config email with "architect"'
  },
  extraTemplateCases: (expectMessage) => {
    it('leaves "$" patterns around the "{agent}" placeholder literal', async () => {
      await expectMessage({
        configChainOpts: { agentEmail: '{agent}$&$\'@example.com', omitModelCoauthor: false },
        matcher: 'toContain',
        expected: 'Co-Authored-By: architect agent <architect$&$\'@example.com>'
      });
    });
  }
});
