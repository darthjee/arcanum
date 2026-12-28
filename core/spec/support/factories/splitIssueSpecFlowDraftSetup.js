import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ArcanumSplitIssueSpecFlowDraft from '../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft.js';
import SplitManifest from '../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import { commandResult } from './specDrivenWorld.js';
import { splitIssueCommandFixture } from './splitIssueCommandFixture.js';

export const ISSUE_ID = '999';
export const HUB = 'docs/agents/specs/my-topic/specs.md';
export const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
export const OTHER_HUB = 'docs/agents/specs/other.md';

/**
 * Wires up the temp repo, the `stderr` spy and the split manifest for the
 * `ArcanumSplitIssueSpecFlowDraft` specs.
 * @returns {object} a mutable state object — `{ repoPath, stderr, manifest }`,
 *   populated once `beforeEach` runs — with the helpers `call`, `writeDraft`,
 *   `record` and `stderrText`.
 */
export function splitIssueSpecFlowDraftSetup() {
  const state = splitIssueCommandFixture();

  beforeEach(() => {
    state.stderr = jasmine.createSpyObj('stderr', ['write']);
    state.manifest = new SplitManifest(state.repoPath, ISSUE_ID);
  });

  /**
   * Runs the command.
   * @param {...string} args - the subcommand and its arguments.
   * @returns {Promise<{stdout: string, code: number}>} the result.
   */
  state.call = (...args) => {
    const command = new ArcanumSplitIssueSpecFlowDraft({ repoPath: state.repoPath }, { stderr: state.stderr });

    return commandResult(() => command.run(ISSUE_ID, ...args));
  };

  /**
   * Writes a draft the way `create_sub_issue_file` does.
   * @param {string} name - the draft's file name.
   * @param {string} [body] - the text after the H1.
   * @returns {Promise<string>} the draft's absolute path.
   */
  state.writeDraft = async (name, body = 'Do the thing.\n') => {
    const file = path.join(state.repoPath, 'docs/agents/issues', name);

    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, `# Title of ${name}\n\n${body}`);

    return file;
  };

  /**
   * Records flow and hub.
   * @param {string} flow - the flow.
   * @returns {Promise<void>} resolves once recorded.
   */
  state.record = async (flow) => {
    await state.manifest.setFlow(flow);
    await state.manifest.setHub(HUB);
  };

  /**
   * @returns {string} everything written to stderr.
   */
  state.stderrText = () => state.stderr.write.calls.allArgs().map(([text]) => text).join('');

  return state;
}
