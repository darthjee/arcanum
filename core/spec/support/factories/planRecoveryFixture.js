import { readFile } from 'node:fs/promises';
import path from 'node:path';
import PlanRecovery from '../../../lib/commands/shared/PlanRecovery.js';
import SpecDrift from '../../../lib/commands/shared/SpecDrift.js';
import IssueClientFactory from '../../../lib/utils/github/IssueClientFactory.js';
import FakeTty from '../dummies/FakeTty.js';
import { createSpecRepo } from '../utils/specRepo.js';
import { commandResult } from './specDrivenWorld.js';
import { HUB, PART_A, POINTER, seedSpec } from './specTopic.js';

export const OTHER_HUB = 'docs/agents/specs/other-topic.md';
export const PLAN_DIR = 'docs/agents/plans/7-topic';
export const SUMMARY = `spec changed since planning: ${HUB}; run /plan-issue 7 to re-plan or re-stamp`;

/**
 * A plan file declaring `hub` and stamped with `revision`.
 * @param {(string|null)} hub - the hub, or null for a plan without a spec.
 * @param {string} revision - the stamp.
 * @returns {string} the content.
 */
export const planContent = (hub, revision) => (hub
  ? `# Plan\n\nSpec: [My topic](${hub})\nSpec revision: \`${revision}\`\n\nThe plan body.\n`
  : '# Plan\n\nThe plan body.\n');

/**
 * An agent index file with a column-0 stamp and an indented one.
 * @param {string} revision - the stamp.
 * @returns {string} the content.
 */
const indexContent = (revision) => `# Node\n\nSpec revision: \`${revision}\`\n\n    Spec revision: \`${revision}\`\n`;

/**
 * Wires up the temp spec repo, seeded with the spec topic, and the fake
 * GitHub collaborators of the `PlanRecovery` specs. Call it inside
 * `describe`.
 * @returns {object} a mutable state object (`repo`, `body`, `getIssue`,
 *   `issueClientFactory`, `stderr`, `stamp`), populated once `beforeEach`
 *   runs, plus the helpers that act on it.
 */
export function planRecoveryFixture() {
  const state = {};

  /**
   * Run the command with a scripted terminal.
   * @param {object} setup - the run.
   * @param {string[]} [setup.answers] - the TTY answers.
   * @param {boolean} [setup.available] - whether the TTY opens.
   * @param {string[]} setup.args - the arguments after the repo path.
   * @param {object} [setup.deps] - extra collaborators.
   * @returns {Promise<{stdout: string, code: number, tty: FakeTty}>} the outcome.
   */
  state.call = async ({ answers = [], available = true, args, deps = {} }) => {
    const { repo, issueClientFactory, stderr } = state;
    const tty = new FakeTty({ answers, available });
    const command = new PlanRecovery({ repoPath: repo.repoPath }, { issueClientFactory, tty, stderr, ...deps });

    return { ...await commandResult(() => command.run(...args)), tty };
  };

  /**
   * Run `plan-recovery 7 <PLAN_DIR> ...` with answers on the TTY.
   * @param {string[]} answers - the TTY answers.
   * @param {...string} flags - the flags.
   * @returns {Promise<object>} the outcome.
   */
  state.menu = (answers, ...flags) => state.call({ answers, args: ['7', PLAN_DIR, ...flags] });

  /**
   * Run without a TTY.
   * @param {...string} flags - the flags.
   * @returns {Promise<object>} the outcome.
   */
  state.noTty = (...flags) => state.call({ available: false, args: ['7', PLAN_DIR, ...flags] });

  /**
   * The current revision of a hub, as `spec-drift --stamp` prints it.
   * @param {string} hub - the hub.
   * @returns {Promise<string>} the revision.
   */
  state.revisionOf = async (hub) => (await new SpecDrift({ repoPath: state.repo.repoPath }).run('--stamp', hub))
    .split('\n')[0].replace('REVISION=', '');

  /**
   * Write and commit the plan.
   * @param {(string|null)} hub - the hub the plan declares.
   * @returns {Promise<void>} resolves once committed.
   */
  state.commitPlan = async (hub = HUB) => {
    await state.repo.write(`${PLAN_DIR}/plan.md`, planContent(hub, state.stamp));
    await state.repo.write(`${PLAN_DIR}/node.md`, indexContent(state.stamp));
    await state.repo.write(`${PLAN_DIR}/node/01-step.md`, `Spec revision: \`${state.stamp}\`\n`);
    await state.repo.commit('plan');
  };

  /**
   * Read a repo file.
   * @param {string} file - the repo-relative path.
   * @returns {Promise<string>} its content.
   */
  state.read = (file) => readFile(path.join(state.repo.repoPath, file), 'utf8');

  /**
   * Edit a part of the spec without committing it.
   * @returns {Promise<void>} resolves once written.
   */
  state.changeSpec = () => state.repo.write(PART_A, '# a\n\nChanged content.\n');

  beforeEach(async () => {
    state.repo = await createSpecRepo();
    state.body = POINTER;
    state.stderr = jasmine.createSpyObj('stderr', ['write']);
    state.getIssue = jasmine.createSpy('getIssue').and.callFake(async () => ({ body: state.body }));
    state.issueClientFactory = new IssueClientFactory();
    spyOn(state.issueClientFactory, 'issueClient').and.returnValue({ getIssue: state.getIssue });

    await seedSpec(state.repo);
    state.stamp = await state.revisionOf(HUB);
  });

  afterEach(async () => {
    await state.repo.cleanup();
  });

  return state;
}
