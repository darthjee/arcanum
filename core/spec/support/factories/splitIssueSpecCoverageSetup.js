import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ArcanumSplitIssueSpecCoverage from '../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecCoverage.js';
import SplitManifest from '../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import { SPEC_DRIVEN_HUB, SPEC_DRIVEN_UNITS, installSpecDrivenHub } from './specDrivenHub.js';
import { buildSpecDrivenWorld, commandResult } from './specDrivenWorld.js';
import { splitIssueCommandFixture } from './splitIssueCommandFixture.js';

export const ISSUE_ID = '999';
export const [RESOLVER, GUARD, ORDERING] = SPEC_DRIVEN_UNITS;
export const PARENT_DRAFT = `${ISSUE_ID}-parent.md`;

/**
 * Wires up the temp repo, the fake GitHub world, the fixture hub and a
 * spec-driven manifest for the `ArcanumSplitIssueSpecCoverage` specs.
 * @returns {object} a mutable state object — `{ repoPath, world, context }`,
 *   populated once `beforeEach` runs — with the helpers `setup`, `call`,
 *   `coverage`, `coverAll` and `writeIssueFile`.
 */
export function splitIssueSpecCoverageSetup() {
  const state = splitIssueCommandFixture();

  /**
   * @param {object} [liveBody] - the parent's live body, when a test needs one.
   * @returns {Promise<void>} resolves once the world and a spec-driven manifest exist.
   */
  state.setup = async (liveBody = '') => {
    Object.assign(state, buildSpecDrivenWorld(state.repoPath, { issueData: { [ISSUE_ID]: { body: liveBody } } }));
    await installSpecDrivenHub(state.repoPath);
    await new SplitManifest(state.repoPath, ISSUE_ID).setMode('spec_driven', SPEC_DRIVEN_HUB);
  };

  beforeEach(async () => {
    await state.setup();
  });

  /**
   * @param {...string} args - the subcommand and its arguments.
   * @returns {Promise<{stdout: string, code: number}>} the result.
   */
  state.call = (...args) => commandResult(() => new ArcanumSplitIssueSpecCoverage(state.context, {
    githubIssueService: state.context._githubIssueService
  }).run(ISSUE_ID, ...args));

  /**
   * @returns {Promise<object>} the recorded coverage.
   */
  state.coverage = async () => (await new SplitManifest(state.repoPath, ISSUE_ID).read()).coverage;

  /**
   * Maps every unit.
   * @returns {Promise<void>} resolves once covered.
   */
  state.coverAll = async () => {
    await state.call('cover', RESOLVER, 'Shared resolver');
    await state.call('cover', GUARD, 'Pointer guard');
    await state.call('waive', ORDERING, 'covered elsewhere');
  };

  /**
   * @param {string} name - the file name.
   * @param {string} content - the content.
   * @returns {Promise<string>} the absolute path.
   */
  state.writeIssueFile = async (name, content) => {
    const file = path.join(state.repoPath, 'docs/agents/issues', name);

    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);

    return file;
  };

  return state;
}
