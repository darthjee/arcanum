import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import DiscussIssueRenderIssue from '../../../lib/commands/discuss-issue/DiscussIssueRenderIssue.js';
import RepoContext from '../../../lib/context/RepoContext.js';
import { resolveInstallPath } from '../../../lib/utils/file/InstallRoot.js';
import { createTempDir, removeTempDir } from '../utils/tempDir.js';

const TEMPLATE = [
  '# Issue: %%TITLE%%',
  '',
  '%%DESCRIPTION%%',
  '',
  '%%PROBLEM%%',
  '',
  '%%EXPECTED_BEHAVIOR%%',
  '',
  '%%SOLUTION%%',
  '',
  '%%BENEFITS%%',
  ''
].join('\n');

const TEMPLATE_PATH = resolveInstallPath('discuss-issue', 'templates', 'issue.tmpl.md');

/**
 * Build a stub `readFile` that returns `TEMPLATE` for the install-root
 * template path, mirroring `DiscussIssueRenderIssue`'s real read — and
 * proving resolution is install-root-relative, since `repoPath` (the
 * temp dir used below) never has a `discuss-issue/` folder in it.
 * @returns {jasmine.Spy} a jasmine spy usable as `readFile`.
 */
function fakeReadFile() {
  return jasmine.createSpy('readFile').and.callFake(async (file) => {
    if (file === TEMPLATE_PATH) {
      return TEMPLATE;
    }

    throw new Error(`unexpected readFile call: ${file}`);
  });
}

/**
 * Wires up the temp repo and fake template read of the
 * `DiscussIssueRenderIssue` specs. Call it inside `describe`.
 * @returns {object} a mutable state object (`repoPath`, `outputFile`),
 *   populated once `beforeEach` runs, plus `newCommand`, `render` and
 *   `outputExists`.
 */
export function discussIssueRenderIssueFixture() {
  const state = {};

  /**
   * @returns {DiscussIssueRenderIssue} a command on the temp repo.
   */
  state.newCommand = () => new DiscussIssueRenderIssue(
    new RepoContext({ repoPath: state.repoPath }), { readFile: state.readFileStub }
  );

  /**
   * Render into the output file and read it back.
   * @param {...string} args - the title and section arguments.
   * @returns {Promise<string>} the written content.
   */
  state.render = async (...args) => {
    await state.newCommand().run(state.outputFile, ...args);

    return readFile(state.outputFile, 'utf8');
  };

  /**
   * @returns {Promise<boolean>} whether the output file was written.
   */
  state.outputExists = () => access(state.outputFile)
    .then(() => true)
    .catch(() => false);

  beforeEach(async () => {
    state.repoPath = await createTempDir();
    state.outputFile = path.join(state.repoPath, 'issue.md');
    state.readFileStub = fakeReadFile();
  });

  afterEach(async () => {
    await removeTempDir(state.repoPath);
  });

  return state;
}
