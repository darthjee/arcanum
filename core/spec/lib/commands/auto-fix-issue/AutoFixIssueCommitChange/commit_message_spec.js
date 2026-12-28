import { COMMIT_CHANGE, ID, MODEL_EMAIL, MODEL_NAME } from '../../../../support/factories/commitCommandSetup.js';
import { itBuildsCommitMessage } from '../../../../support/sharedExamples/commitMessageSharedExamples.js';

// `AutoFixIssueCommitChange` — see `support/factories/commitCommandSetup.js`.

const TYPE = 'fix';
const SCOPE = 'core';
const SUBJECT = 'fix the thing';
const AGENT = COMMIT_CHANGE.agent;

/**
 * The body and `Addresses-Comment` trailer cases.
 * @param {Function} expectMessage - see `itBuildsCommitMessage`.
 * @returns {void}
 */
function itAddsBodyAndCommentTrailers(expectMessage) {
  it('includes the body trailer, blank-line separated, when body is given', async () => {
    await expectMessage({
      runArgs: [TYPE, SCOPE, ID, SUBJECT, AGENT, MODEL_NAME, MODEL_EMAIL, 'the body text'],
      configChainOpts: { agentEmail: undefined, omitModelCoauthor: false },
      expected:
        'fix(core): fix the thing (issue #999)\n\n' +
        'the body text\n\n' +
        'Co-Authored-By: Node Agent <node@example.com>\n' +
        'Co-Authored-By: backend agent <node@example.com>'
    });
  });

  it('includes the Addresses-Comment trailer, blank-line separated, when comment_url is given', async () => {
    await expectMessage({
      runArgs: [
        TYPE, SCOPE, ID, SUBJECT, AGENT, MODEL_NAME, MODEL_EMAIL, undefined, 'https://example.com/pr/1#c1'
      ],
      configChainOpts: { agentEmail: undefined, omitModelCoauthor: false },
      expected:
        'fix(core): fix the thing (issue #999)\n\n' +
        'Addresses-Comment: https://example.com/pr/1#c1\n\n' +
        'Co-Authored-By: Node Agent <node@example.com>\n' +
        'Co-Authored-By: backend agent <node@example.com>'
    });
  });

  it('includes both body and Addresses-Comment trailers when both are given', async () => {
    await expectMessage({
      runArgs: [
        TYPE, SCOPE, ID, SUBJECT, AGENT, MODEL_NAME, MODEL_EMAIL, 'the body text',
        'https://example.com/pr/1#c1'
      ],
      configChainOpts: { agentEmail: undefined, omitModelCoauthor: false },
      expected:
        'fix(core): fix the thing (issue #999)\n\n' +
        'the body text\n\n' +
        'Addresses-Comment: https://example.com/pr/1#c1\n\n' +
        'Co-Authored-By: Node Agent <node@example.com>\n' +
        'Co-Authored-By: backend agent <node@example.com>'
    });
  });
}

itBuildsCommitMessage(COMMIT_CHANGE, {
  titles: {
    subjectOnly: 'builds the subject-only message, with no body/comment trailers, when neither is given',
    newTemplate: 'resolves the agent email via config when the "new" template ' +
      '(.github/commit_message_template-2.0.md) is present',
    placeholder: 'substitutes a "{agent}" placeholder in the resolved config email with the agent name'
  },
  extraCases: itAddsBodyAndCommentTrailers,
  extraTemplateCases: (expectMessage) => {
    it('inserts a "$&"-containing agent name verbatim into the "{agent}" placeholder', async () => {
      await expectMessage({
        runArgs: [TYPE, SCOPE, ID, SUBJECT, 'x$&$`y', MODEL_NAME, MODEL_EMAIL],
        configChainOpts: { agentEmail: '{agent}@example.com', omitModelCoauthor: false },
        matcher: 'toContain',
        expected: 'Co-Authored-By: x$&$`y agent <x$&$`y@example.com>'
      });
    });
  }
});
