import path from 'node:path';
import { commitCommandRepoFixture, MODEL_EMAIL, MODEL_NAME } from '../factories/commitCommandSetup.js';
import { expectCommitMessage, fakeConfigChain, fakeGitExecFileAsync } from '../factories/commitCommandFixtures.js';

// The coauthor trailer and commit template engine cases asserted by the
// three commit command spec directories. `command` is one of the
// descriptions of `commitCommandSetup.js`.

/**
 * The commit template engine suite.
 * @param {object} command - the command's description.
 * @param {Function} expectMessage - `(options) => Promise`, running
 *   `expectCommitMessage` for this command.
 * @param {object} state - the temp repo state.
 * @param {{newTemplate: string, placeholder: string}} titles - the
 *   titles that differ between commands.
 * @param {Function} extraCases - `(expectMessage) => void`, defining
 *   further examples in this suite.
 * @returns {void}
 */
function itResolvesAgentEmailPerTemplate(command, expectMessage, state, titles, extraCases) {
  const { agent } = command;
  const template = (name) => ({ path: path.join(state.repoPath, '.github', name) });
  const configured = { agentEmail: `${agent}@example.com`, omitModelCoauthor: false };
  const configuredTrailer = `Co-Authored-By: ${agent} agent <${agent}@example.com>`;
  const fallbackTrailer = `Co-Authored-By: ${agent} agent <${MODEL_EMAIL}>`;

  describe('commit template engine', () => {
    it(titles.newTemplate, async () => {
      await expectMessage({
        configChainOpts: configured,
        template: template('commit_message_template-2.0.md'),
        matcher: 'toContain',
        expected: configuredTrailer,
        configChainReadArgs: [state.repoPath, 'git', `agents.${agent}`, 'email']
      });
    });

    it(
      'falls back to the model email, ignoring any config value, when only the "old" template ' +
        '(.github/commit_message_template.md) is present',
      async () => {
        await expectMessage({
          configChainOpts: configured,
          template: template('commit_message_template.md'),
          matcher: 'toContain',
          expected: fallbackTrailer
        });
      }
    );

    it('defaults to the "new" template shape when neither template file exists', async () => {
      await expectMessage({ configChainOpts: configured, matcher: 'toContain', expected: configuredTrailer });
    });

    it('falls back to the model email when the resolved config email is an explicit ""', async () => {
      await expectMessage({
        configChainOpts: { agentEmail: '', omitModelCoauthor: false },
        matcher: 'toContain',
        expected: fallbackTrailer
      });
    });

    it(titles.placeholder, async () => {
      await expectMessage({
        configChainOpts: { agentEmail: '{agent}@example.com', omitModelCoauthor: false },
        matcher: 'toContain',
        expected: configuredTrailer
      });
    });

    extraCases(expectMessage);
  });
}

/**
 * The commit message construction suite.
 * @param {object} command - the command's description.
 * @param {object} options - what differs between commands.
 * @param {{subjectOnly: string, newTemplate: string, placeholder: string}} options.titles -
 *   the titles that differ between commands.
 * @param {Function} [options.extraCases] - `(expectMessage, state) => void`,
 *   defining further examples in the suite.
 * @param {Function} [options.extraTemplateCases] - `(expectMessage) => void`,
 *   defining further examples in the template engine suite.
 * @returns {void}
 */
export function itBuildsCommitMessage(command, { titles, extraCases, extraTemplateCases = () => {} }) {
  const { agent, subject, CommandClass, execFileAsyncOpts } = command;

  describe(`${command.name} #run commit message construction`, () => {
    const state = commitCommandRepoFixture(command);
    const expectMessage = ({ runArgs = command.args(state), ...options }) => expectCommitMessage({
      CommandClass, repoPath: state.repoPath, runArgs, execFileAsyncOpts, ...options
    });

    it(titles.subjectOnly, async () => {
      await expectMessage({
        configChainOpts: { agentEmail: undefined, omitModelCoauthor: false },
        assertCommitArgs: true,
        expected:
          `${subject}\n\n` +
          'Co-Authored-By: Node Agent <node@example.com>\n' +
          `Co-Authored-By: ${agent} agent <node@example.com>`
      });
    });

    it('omits the model Co-Authored-By trailer when model_coauthor_omitted resolves true', async () => {
      await expectMessage({
        configChainOpts: { agentEmail: `${agent}@example.com`, omitModelCoauthor: true },
        expected: `${subject}\n\nCo-Authored-By: ${agent} agent <${agent}@example.com>`
      });
    });

    it(
      'omits every Co-Authored-By trailer, and the blank separator line, when model_coauthor_omitted ' +
        'resolves true and the agent email falls back to the model email',
      async () => {
        await expectMessage({
          configChainOpts: { agentEmail: undefined, omitModelCoauthor: true },
          expected: subject
        });
      }
    );

    it('builds the trailers through an injected coauthorTrailers collaborator', async () => {
      const execFileAsync = fakeGitExecFileAsync(execFileAsyncOpts);
      const configChain = fakeConfigChain({});
      const coauthorTrailers = { lines: jasmine.createSpy('lines').and.resolveTo(['Trailer: one']) };
      const { repoPath } = state;
      const instance = new CommandClass({ repoPath }, { execFileAsync, configChain, coauthorTrailers });

      await instance.run(...command.args(state));

      const commitCall = execFileAsync.calls.all().find((call) => call.args[1][0] === 'commit');

      expect(coauthorTrailers.lines).toHaveBeenCalledWith(repoPath, agent, MODEL_NAME, MODEL_EMAIL);
      expect(commitCall.args[2].input).toEqual(`${subject}\n\nTrailer: one`);
    });

    it('keeps the model Co-Authored-By trailer when model_coauthor_omitted resolves false', async () => {
      await expectMessage({
        configChainOpts: { agentEmail: undefined, omitModelCoauthor: false },
        matcher: 'toContain',
        expected: 'Co-Authored-By: Node Agent <node@example.com>'
      });
    });

    extraCases?.(expectMessage, state);

    itResolvesAgentEmailPerTemplate(command, expectMessage, state, titles, extraTemplateCases);
  });
}
