import SpecFoldPreflight from '../../../lib/utils/spec-hub/SpecFoldPreflight.js';
import { createSpecRepo } from '../utils/specRepo.js';
import { HUB, TOPIC } from './specTopic.js';

export const SINGLE = 'docs/agents/specs/small.md';
export const FOLD_ISSUE = '50';

/**
 * @param {object} [options] - the hub's fields.
 * @param {string} [options.status] - the Status value; `null` omits it.
 * @param {string} [options.foldedBy] - the Folded by value; `null` omits it.
 * @param {string[]} [options.rows] - the fold map rows.
 * @param {string[]} [options.parts] - the listed part names.
 * @returns {string} the hub text.
 */
export const hubText = ({
  status = 'Implementing', foldedBy = `#${FOLD_ISSUE}`, rows = null, parts = ['a.md']
} = {}) => [
  '# Spec',
  '',
  ...(status === null ? [] : [`- **Status:** ${status}`]),
  '- **Origin:** #1',
  ...(foldedBy === null ? [] : [`- **Folded by:** ${foldedBy}`]),
  '',
  '## Goal',
  '',
  '## Parts',
  '',
  ...parts.map((part) => `- [${part}](${part})`),
  '',
  '## Fold map',
  '',
  '| Part / section | Destination |',
  '| --- | --- |',
  ...(rows ?? ['| hub: Goal | `drop` |', ...parts.map((part) => `| \`${part}\` | \`docs/agents/a.md\` |`)])
].join('\n') + '\n';

/**
 * Register the throwaway repo lifecycle of the `SpecFoldPreflight` specs;
 * call it from inside a `describe`.
 * @returns {object} `{ repo, issues, preflight, addSpec, check, failures }` —
 *   `repo` and `preflight` are populated once `beforeEach` runs; assign
 *   `issues` to change the open issues the preflight sees.
 */
export function specFoldPreflightFixture() {
  const world = { repo: undefined, issues: undefined, preflight: undefined };

  /**
   * Write the clean directory spec and commit it on the base ref.
   * @param {object} [options] - the hub options.
   * @param {boolean} [options.commit] - whether to commit.
   * @returns {Promise<void>} resolves once written.
   */
  world.addSpec = async (options = {}) => {
    await world.repo.write(HUB, hubText(options));
    await world.repo.write(`${TOPIC}/a.md`, '# A\n\n## One\n');
    await world.repo.commit('add spec');
  };

  /**
   * @param {string} [hub] - the hub path.
   * @returns {Promise<Array<{check: string, detail: string}>>} the failures.
   */
  world.check = (hub = HUB) => world.preflight.check(hub, FOLD_ISSUE);

  /**
   * @param {string} [hub] - the hub path.
   * @returns {Promise<string[]>} the failures as `check: detail`.
   */
  world.failures = async (hub) => (await world.check(hub)).map(({ check: name, detail }) => `${name}: ${detail}`);

  beforeEach(async () => {
    world.repo = await createSpecRepo();
    world.issues = [];
    world.preflight = new SpecFoldPreflight({
      repoPath: world.repo.repoPath,
      repoConfig: { getSafeBranch: async () => 'main' },
      issueClient: { listOpenIssues: async () => world.issues }
    });
  });

  afterEach(async () => {
    await world.repo.cleanup();
  });

  return world;
}
