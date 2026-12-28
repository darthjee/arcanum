import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ArcanumSplitIssueCreateSubIssue from '../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueCreateSubIssue.js';
import ArcanumSplitIssuePushSubIssues from '../../../lib/commands/arcanum-split-issue/ArcanumSplitIssuePushSubIssues.js';
import ArcanumSplitIssueSpecFlowDraft from '../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft.js';
import ArcanumSplitIssueSpecFlowLink from '../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink.js';
import SplitManifest from '../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import SpawnIssue from '../../../lib/commands/shared/SpawnIssue.js';
import SpecTypeLabelApplier from '../../../lib/utils/spec-hub/SpecTypeLabelApplier.js';
import SpecTypeLabels from '../../../lib/utils/spec-hub/SpecTypeLabels.js';
import { buildSpecDrivenWorld, commandResult } from './specDrivenWorld.js';
import { splitIssueCommandFixture } from './splitIssueCommandFixture.js';

export const ISSUE_ID = '999';
export const HUB = 'docs/agents/specs/my-topic/specs.md';
export const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
export const FLOW_A_TYPES = ['generation', 'enhancement', 'enhancement', 'implementation_split', 'fold'];
export const FLOW_B_TYPES = ['generation', 'enhancement', 'enhancement', 'implementation', 'implementation', 'fold'];

/**
 * Wires up the temp repo, the fake GitHub world and the split commands for
 * the `ArcanumSplitIssueSpecFlowLink` specs.
 * @returns {object} a mutable state object — `{ repoPath, world, context }`,
 *   populated once `beforeEach` runs — with the helpers `buildWorld`, `draft`,
 *   `link`, `push`, `prepare`, `manifest` and `specLabelAdds`.
 */
export function splitIssueSpecFlowLinkSetup() {
  const state = splitIssueCommandFixture();
  let stderr;

  /**
   * Builds the world and the context around it, replacing any previous ones.
   * @param {object} [worldOptions] - options for `createFakeGithubWorld`.
   * @returns {void}
   */
  state.buildWorld = (worldOptions) => {
    Object.assign(state, buildSpecDrivenWorld(state.repoPath, worldOptions));
  };

  beforeEach(() => {
    stderr = jasmine.createSpyObj('stderr', ['write']);
    state.buildWorld();
  });

  /**
   * @param {...string} args - the draft subcommand and its arguments.
   * @returns {Promise<{stdout: string, code: number}>} the result.
   */
  state.draft = (...args) => commandResult(
    () => new ArcanumSplitIssueSpecFlowDraft(state.context, { stderr }).run(ISSUE_ID, ...args)
  );

  /**
   * @param {...string} pairs - the `<draft_file>:<id>` pairs.
   * @returns {Promise<{stdout: string, code: number}>} the result.
   */
  state.link = (...pairs) => {
    const labelApplier = new SpecTypeLabelApplier({ execFileAsync: state.world.execFileAsync });

    return commandResult(() => new ArcanumSplitIssueSpecFlowLink(state.context, {
      githubIssueService: state.context._githubIssueService,
      labelApplier
    }).run(ISSUE_ID, ...pairs));
  };

  /**
   * Pushes every draft through the real push-sub-issues command.
   * @returns {Promise<string[]>} the `CREATED` pairs.
   */
  state.push = async () => {
    const createSubIssue = new ArcanumSplitIssueCreateSubIssue(state.context, {
      spawnIssue: new SpawnIssue(state.context, {
        execFileAsync: state.world.execFileAsync, sleepFn: async () => {}
      })
    });
    const stdout = await new ArcanumSplitIssuePushSubIssues(state.context, { createSubIssue }).run(ISSUE_ID);

    return stdout.split('\n').find((line) => line.startsWith('CREATED=')).slice('CREATED='.length).split(',');
  };

  /**
   * Writes drafts for the types and records flow, hub and types, as the
   * split does.
   * @param {string} flow - the flow.
   * @param {string[]} types - each draft's type, in count order.
   * @param {object} [options] - options.
   * @param {string} [options.generationBody] - the generation draft's body.
   * @returns {Promise<void>} resolves once the set passes `check`.
   */
  state.prepare = async (flow, types, { generationBody } = {}) => {
    const dir = path.join(state.repoPath, 'docs/agents/issues');

    await mkdir(dir, { recursive: true });
    await new SplitManifest(state.repoPath, ISSUE_ID).setFlow(flow);
    await state.draft('hub', HUB);

    for (const [index, type] of types.entries()) {
      const name = `${ISSUE_ID}_${String(index + 1).padStart(2, '0')}_${type}.md`;

      const body = (type === 'generation' && generationBody) || `Body ${index + 1}.`;

      await writeFile(path.join(dir, name), `# Title ${index + 1}\n\n${body}\n`);
      await state.draft('type', name, type);
    }

    expect(await state.draft('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
  };

  /**
   * @returns {Promise<(object|null)>} the manifest.
   */
  state.manifest = () => new SplitManifest(state.repoPath, ISSUE_ID).read();

  /**
   * @returns {object[]} the calls made so far, narrowed to what the link made.
   */
  state.specLabelAdds = () => state.world.labelAdds
    .map(({ issue, labels }) => ({ issue, labels: labels.filter((label) => SpecTypeLabels.typesOf([label]).length) }))
    .filter(({ labels }) => labels.length > 0);

  return state;
}
