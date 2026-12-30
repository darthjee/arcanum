import SpecDialogue from '../../../lib/commands/shared/SpecDialogue.js';
import IssueClientFactory from '../../../lib/utils/github/IssueClientFactory.js';
import GuardedIssueBodyPush from '../../../lib/services/GuardedIssueBodyPush.js';
import FakeTty from '../dummies/FakeTty.js';
import { createSpecRepo } from '../utils/specRepo.js';
import { commandResult } from './specDrivenWorld.js';
import { POINTER, TOPIC, seedSpec } from './specTopic.js';

export const OLD_HUB = 'docs/agents/specs/old-topic.md';
export const NEW_HUB = 'docs/agents/specs/new-topic.md';
export const ESC = String.fromCharCode(27);

const SINGLE_CONTENT = '# Old topic\n\nA spec that is long enough for git to see the rename.\n\nSecond paragraph.\n';

/**
 * The lines of a stdout, without the trailing newline.
 * @param {string} stdout - the stdout.
 * @returns {string[]} the lines.
 */
export const linesOf = (stdout) => stdout.split('\n').filter(Boolean);

/**
 * Wires up the temp spec repo and the fake GitHub collaborators of the
 * `SpecDialogue` specs. Call it inside `describe`.
 * @returns {object} a mutable state object (`repo`, `body`, `bodyReads`,
 *   `getIssue`, `updateIssue`, `issueClientFactory`, `push`, `resolver`,
 *   `stderr`), populated once `beforeEach` runs, plus the helpers that act
 *   on it.
 */
export function specDialogueFixture() {
  const state = {};

  /**
   * Run the command with a scripted terminal.
   * @param {object} setup - the run.
   * @param {string[]} [setup.answers] - the TTY answers.
   * @param {boolean} [setup.available] - whether the TTY opens.
   * @param {string[]} setup.args - the arguments after the repo path.
   * @returns {Promise<{stdout: string, code: number, tty: FakeTty}>} the outcome.
   */
  state.call = async ({ answers = [], available = true, args }) => {
    const { repo, issueClientFactory, push, resolver, stderr } = state;
    const tty = new FakeTty({ answers, available });
    const command = new SpecDialogue(
      { repoPath: repo.repoPath },
      { issueClientFactory, push, tty, stderr, ...(resolver ? { resolver } : {}) }
    );

    return { ...await commandResult(() => command.run(...args)), tty };
  };

  /**
   * Run `spec-dialogue 7 --context discuss ...` with answers on the TTY.
   * @param {string[]} answers - the TTY answers.
   * @param {...string} extra - extra flags.
   * @returns {Promise<object>} the outcome.
   */
  state.discuss = (answers, ...extra) => state.call({ answers, args: ['7', '--context', 'discuss', ...extra] });

  /**
   * Run without a TTY.
   * @param {...string} args - the arguments after the issue id.
   * @returns {Promise<object>} the outcome.
   */
  state.noTty = (...args) => state.call({ available: false, args: ['7', ...args] });

  /**
   * Commit with a fixed committer date, so "latest" is unambiguous.
   * @param {string} message - the message.
   * @param {string} time - the ISO date.
   * @returns {Promise<string>} the commit sha.
   */
  state.commitAt = async (message, time) => {
    process.env.GIT_COMMITTER_DATE = time;

    try {
      return await state.repo.commit(message);
    } finally {
      delete process.env.GIT_COMMITTER_DATE;
    }
  };

  /**
   * Add the hub and its parts.
   * @returns {Promise<string>} the commit sha.
   */
  state.addSpec = () => seedSpec(state.repo);

  /**
   * Add the spec, then delete it all in a later commit.
   * @returns {Promise<string>} the deletion commit.
   */
  state.addThenDeleteSpec = async () => {
    await state.addSpec();
    await state.repo.git('rm', '-r', '--quiet', TOPIC);

    return state.repo.commit('delete spec');
  };

  /**
   * Add a single-file spec and rename it.
   * @returns {Promise<string>} the rename commit.
   */
  state.renameSpec = async () => {
    await state.repo.write(OLD_HUB, SINGLE_CONTENT);
    await state.repo.commit('add old topic');
    await state.repo.git('mv', OLD_HUB, NEW_HUB);

    return state.repo.commit('rename topic');
  };

  beforeEach(async () => {
    state.repo = await createSpecRepo();
    state.body = POINTER;
    state.bodyReads = 0;
    state.resolver = null;
    state.getIssue = jasmine.createSpy('getIssue').and.callFake(async () => {
      state.bodyReads += 1;

      return { body: state.body };
    });
    state.updateIssue = jasmine.createSpy('updateIssue').and.callFake(async (id, payload) => {
      state.body = payload.body;
    });
    state.issueClientFactory = new IssueClientFactory();
    spyOn(state.issueClientFactory, 'issueClient')
      .and.returnValue({ getIssue: state.getIssue, updateIssue: state.updateIssue });
    state.push = new GuardedIssueBodyPush({
      origin: { resolve: async () => ({ repo: 'darthjee/arcanum' }) },
      issueClientFactory: state.issueClientFactory
    });
    state.stderr = { write: jasmine.createSpy('stderr.write') };
  });

  afterEach(async () => {
    await state.repo.cleanup();
  });

  return state;
}
